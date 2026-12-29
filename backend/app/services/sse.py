"""In-process Server-Sent Events broadcaster for live order tracking.

Each subscribed browser tab gets its own ``asyncio.Queue``. Publishers push from
sync request handlers via :func:`publish`, which is safe because FastAPI runs
handlers on a threadpool while the SSE generator awaits inside the event loop.
"""

from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from typing import Any, AsyncIterator

# order_id -> set of subscriber queues
_SUBSCRIBERS: dict[str, set[asyncio.Queue]] = defaultdict(set)
_LOCK = asyncio.Lock()
HEARTBEAT_SECONDS = 15.0


class Broadcaster:
    """Fan-out hub keyed by order id, with a shared 'all' channel for admin."""

    def __init__(self) -> None:
        self._subs: dict[str, set[asyncio.Queue]] = defaultdict(set)
        self._loop: asyncio.AbstractEventLoop | None = None

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def subscribe(self, channel: str) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=64)
        self._subs[channel].add(queue)
        return queue

    def unsubscribe(self, channel: str, queue: asyncio.Queue) -> None:
        self._subs.get(channel, set()).discard(queue)
        if not self._subs.get(channel):
            self._subs.pop(channel, None)

    def publish(self, channel: str, event: str, data: dict[str, Any]) -> int:
        """Thread-safe push. Returns the number of live subscribers notified."""
        payload = json.dumps({"event": event, "data": data}, default=str)
        queues = list(self._subs.get(channel, set()))
        for queue in queues:
            try:
                if self._loop is not None and not self._loop.is_closed():
                    self._loop.call_soon_threadsafe(self._offer, queue, payload)
                else:  # pragma: no cover - unit tests / no loop yet
                    self._offer(queue, payload)
            except RuntimeError:
                continue
        # Mirrors always receive admin-visible traffic on their own channel too.
        if channel != "admin":
            for queue in list(self._subs.get("admin", set())):
                try:
                    if self._loop is not None and not self._loop.is_closed():
                        self._loop.call_soon_threadsafe(
                            self._offer, queue, json.dumps({"event": event, "data": data}, default=str)
                        )
                    else:
                        self._offer(queue, payload)
                except RuntimeError:
                    continue
        return len(queues)

    @staticmethod
    def _offer(queue: asyncio.Queue, payload: str) -> None:
        try:
            queue.put_nowait(payload)
        except asyncio.QueueFull:  # slow consumer — drop the oldest, keep newest
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                pass

    def channel_count(self, channel: str) -> int:
        return len(self._subs.get(channel, set()))

    def total(self) -> int:
        return sum(len(v) for v in self._subs.values())


broadcaster = Broadcaster()


async def stream_events(channel: str, queue: asyncio.Queue) -> AsyncIterator[str]:
    """Yield SSE-formatted frames until the client disconnects."""
    welcome = json.dumps({"event": "connected", "data": {"channel": channel}}, default=str)
    yield f"event: connected\ndata: {welcome}\n\n"
    while True:
        try:
            payload = await asyncio.wait_for(queue.get(), timeout=HEARTBEAT_SECONDS)
        except asyncio.TimeoutError:
            yield ": keep-alive\n\n"
            continue
        except asyncio.CancelledError:  # pragma: no cover
            break
        yield f"data: {payload}\n\n"


def publish_order_update(order_id: str, event: str, data: dict[str, Any]) -> int:
    return broadcaster.publish(order_id, event, data)


def bind_loop(loop: asyncio.AbstractEventLoop) -> None:
    broadcaster.bind_loop(loop)
