"""Local launcher with privacy-preserving defaults.

The API is stateless: request bodies are used only in memory for the current
response. Uvicorn access logs are disabled because they would otherwise record
client IPs and request paths to a log stream/file.
"""

from __future__ import annotations

import os

import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
        access_log=False,
    )
