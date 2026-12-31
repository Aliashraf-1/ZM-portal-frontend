# Direct video upload deployment

New video uploads send the complete file in one multipart request, including videos up to 1 GiB (1,073,741,824 bytes). No application-managed video chunks, chunk checkpoint calls, assembly, or automatic chunk fallback. PDFs and images retain their existing upload protocol.

Production video requests go directly from https://zameendost.online to https://api.zameendost.online to avoid the Next.js reverse proxy. Laravel still requires the existing authenticated administrator bearer token; only the trusted production origin is used. CORS and TLS must be configured and tested. Local development and browser regression tests use the same-origin route.

A size rejection (413) is a hosting configuration issue, not permission to split the file. A lost response or cancellation is reconciled with the original upload receipt; retry the whole original file with the same reference. Legacy partial chunk data is not deleted or overwritten by this release.

Check the effective web PHP configuration (not CLI alone), upload_max_filesize >= 1024M, post_max_size > 1024M (e.g. 1100M), request-body limits, LiteSpeed/proxy transfer timeouts and PHP input time, and free temporary/final storage. A slow 1 GiB upload may exceed the existing 600 second input timeout. Configure an appropriate bounded timeout based on actual hosting capacity; do not increase memory to hold the file. A 1 GiB file at 10 Mbps requires about 14 minutes just to send. Do not claim 1 GiB production support until a real authenticated test confirms it.

The automated size-policy test uses small fixtures with substituted file-size metadata. It does not transfer 1 GiB over the network. Verify actual 5/25/100/250/500/1024 MiB test videos on isolated test resources, correct byte counts, duration/playback, transfer time, memory, response recovery and legacy resources. If hosting cannot accept a single request, use compatible authorized storage or upgrade the hosting; do not silently fall back to chunks.
