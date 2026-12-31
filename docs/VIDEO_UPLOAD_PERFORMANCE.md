# Video upload performance release

- Existing videos, PDFs, records and resource paths are unchanged.
- Fresh videos up to 8 MiB use direct multipart upload by default; an explicit build-time `NEXT_PUBLIC_VIDEO_DIRECT_UPLOAD_MB` (5–32) can raise the limit only after verifying the frontend proxy and the effective backend HTTP/PHP limits. A repository .user.ini is not proof of the live limits.
- A definitive 413 on a fresh direct video above 5 MiB checks its existing receipt before falling back to 5 MiB chunks under the same UUID. Network failures and unknown responses never cause a second final write.
- Resumed references retain their original 5 MiB boundaries. New chunked videos of at least three chunks use two bounded in-flight requests; the API still locks each upload session for writes and assembly.
- Cancel stops transfers, not an already-started finalization. The upload reference remains available for safe checking/resume.
- Progress measures unique logical bytes. Speed is based on actual transfer events, excludes checkpointed bytes, and is an estimate rather than a promise.
- Verify live with isolated 5/10/25/50/100/250/500 MiB files as supported, mobile interruptions, and playback. Compare network waterfall, PHP/Laravel logs (training_upload_finalization), and actual bytes/time. Do not use existing production resources as test fixtures.
- If the server rejects chunks themselves, check effective PHP upload_max_filesize/post_max_size, reverse proxy request-body limits, free space for parts plus assembly, storage permissions, and server error logs before changing thresholds.
