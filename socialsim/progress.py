"""Plain terminal progress for concurrent stages; no model or payload logging."""
import asyncio
import time
from datetime import datetime

HEARTBEAT_SECONDS = 15


def progress(message):
    print(f'[{datetime.now():%H:%M:%S}] {message}',flush=True)


async def gather_progress(label, jobs):
    jobs = list(jobs)
    total, done = len(jobs), 0
    started = time.monotonic()
    def report(waiting=False):
        percent = 100*done/total if total else 100
        progress(f'{label}: {done}/{total} ({percent:.0f}%)，耗时 {time.monotonic()-started:.1f}s'+('，等待中' if waiting else ''))
    report()
    if not jobs:return []
    def completed(task):
        nonlocal done
        if task.cancelled() or task.exception() is not None:return
        done += 1
        if done==1 or done==total or done % max(1,total//20)==0:
            report()
    async def heartbeat():
        while True:
            await asyncio.sleep(HEARTBEAT_SECONDS)
            report(waiting=True)
    tasks = [asyncio.ensure_future(job) for job in jobs]
    for task in tasks:task.add_done_callback(completed)
    monitor = asyncio.create_task(heartbeat())
    try:
        return await asyncio.gather(*tasks)
    except BaseException:
        for task in tasks:task.cancel()
        await asyncio.gather(*tasks,return_exceptions=True)
        progress(f'{label}: 中断，已完成 {done}/{total}')
        raise
    finally:
        monitor.cancel()
        await asyncio.gather(monitor,return_exceptions=True)
