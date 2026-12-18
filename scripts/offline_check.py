"""Cold-start historical replay with Python socket connections denied."""

import sys


def main():
    attempts = []

    def guard(event, args):
        if event in ("socket.connect", "socket.getaddrinfo", "socket.sendto"):
            attempts.append(event)
            raise RuntimeError("Network use during offline check")

    sys.addaudithook(guard)
    from fastapi.testclient import TestClient

    from drift.api import create_app

    with TestClient(create_app()) as client:
        metadata = client.get("/metadata").raise_for_status().json()
        run = client.post("/runs", json=metadata["defaults"]).raise_for_status().json()
        assert len(run["frames"]) == 25
        assert run["sha256"] == metadata["sha256"]
        assert not attempts, attempts
        print(run["frames"][-1]["stats"])


if __name__ == "__main__":
    main()
