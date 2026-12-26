"""One queue and one worker, because Patram handles one read at a time. Uploads and replies stay in memory or a temporary folder and go when the job goes."""
import queue
import secrets
import shutil
import tempfile
import threading
import time
import traceback
from contextlib import nullcontext

from yathavat.patram import CROP_PROMPT, Patram, png_bytes

MAX_WAITING, KEEP, IDLE = 8, 40, 180


class Busy(Exception):
    pass


class Problem(RuntimeError):
    """A failure worded for the person using the app. Any other error goes to the server log, and they see a plain message."""


class Stopped(Exception):
    pass


class Job:
    def __init__(self, kind, run, headers=None, **data):
        self.id, self.kind, self.run, self.headers = secrets.token_urlsafe(12), kind, run, headers or {}
        self.state, self.error, self.data = "queued", None, data
        self.images, self.source, self.seen, self.stop = {}, {}, time.time(), False

    def view(self, ahead=0):
        return dict(id=self.id, kind=self.kind, state=self.state, error=self.error, ahead=ahead, **self.data)


class Reader:
    """What the checker sees as Patram. Reports each read as it lands, and stops between reads if the visitor has gone."""

    def __init__(self, patram, job, on_read=None):
        self.patram, self.job, self.on_read, self.n = patram, job, on_read, 0

    def ask(self, image, prompt):
        if self.job.stop or time.time() - self.job.seen > IDLE:
            raise Stopped()
        what = "page" if prompt != CROP_PROMPT else "value" if self.n == 0 else "piece"
        self.n += prompt == CROP_PROMPT
        entry = dict(what=what, state="reading", raw=None, seconds=None, image=None)
        if what != "page":
            name = f"read{self.n}"
            self.job.images[name] = image if isinstance(image, bytes) else png_bytes(image)
            entry["image"] = name
        if self.on_read:
            self.on_read(entry)
        r = self.patram.ask(image, prompt)
        entry.update(state="failed" if r["error"] else "done", raw=r["raw"], seconds=r["seconds"])
        return r


class Jobs:
    def __init__(self, around=None):
        """around(headers) wraps each job, so a host can attach the visitor's own GPU allowance."""
        self.around = around or (lambda headers: nullcontext())
        self.generate, self.jobs, self.q, self.lock = None, {}, queue.Queue(), threading.Lock()
        threading.Thread(target=self._loop, daemon=True).start()

    def waiting(self):
        with self.lock:
            return [j for j in self.jobs.values() if j.state in ("queued", "running")]

    def add(self, job):
        if len(self.waiting()) >= MAX_WAITING:
            raise Busy()
        with self.lock:
            self.jobs[job.id] = job
            done = [j for j in self.jobs.values() if j.state not in ("queued", "running")]
            for j in sorted(done, key=lambda j: j.seen)[:max(0, len(self.jobs) - KEEP)]:
                del self.jobs[j.id]
        self.q.put(job)
        return job

    def get(self, job_id):
        j = self.jobs.get(job_id)
        if j:
            j.seen = time.time()
        return j

    def view(self, job):
        ahead = 0
        if job.state == "queued":
            for j in self.waiting():
                if j is job:
                    break
                ahead += 1
        return job.view(ahead)

    def _loop(self):
        while True:
            job = self.q.get()
            if job.stop or time.time() - job.seen > IDLE:
                job.state = "stopped"
                continue
            job.state, tmp = "running", tempfile.mkdtemp(prefix="yathavat_")
            try:
                with self.around(job.headers):
                    job.run(job, Patram(f"{tmp}/calls.jsonl", f"{tmp}/images", self.generate))
                job.state = "done"
            except Stopped:
                job.state = "stopped"
            except Exception as e:
                traceback.print_exc()
                job.state, job.error = "failed", str(e)[:300] if isinstance(e, Problem) else "Something went wrong during this check, so it stopped. Nothing was accepted. Run it again."
            finally:
                shutil.rmtree(tmp, ignore_errors=True)
