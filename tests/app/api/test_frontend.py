import sys
from pathlib import Path

import pytest
from starlette.applications import Starlette
from starlette.responses import PlainTextResponse
from starlette.routing import Mount, Route
from starlette.testclient import TestClient

from invokeai.app.api.frontend import mount_frontend
from invokeai.frontend.cli.arg_parser import InvokeAIArgs


@pytest.fixture
def frontend_root(tmp_path: Path) -> Path:
    for name, marker in [("web", "new frontend"), ("webv1", "legacy frontend")]:
        bundle = tmp_path / name / "dist"
        (bundle / "assets").mkdir(parents=True)
        (bundle / "index.html").write_text(marker)
        (bundle / "assets" / "main.js").write_text(f"console.log('{marker}')")
    root = tmp_path / "web"
    (root / "static" / "docs").mkdir(parents=True)
    (root / "static" / "docs" / "invoke-favicon-docs.svg").write_text("<svg>docs favicon</svg>")
    return root


@pytest.fixture
def cli(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(InvokeAIArgs, "args", None)
    monkeypatch.setattr(InvokeAIArgs, "did_parse", False)

    def parse(*flags: str):
        monkeypatch.setattr(sys, "argv", ["invokeai-web", *flags])
        return InvokeAIArgs.parse_args()

    return parse


@pytest.mark.parametrize("prefix", ["", "/invoke"])
@pytest.mark.parametrize(
    ("flags", "marker"),
    [([], "legacy frontend"), (["--web-legacy"], "legacy frontend"), (["--web-new"], "new frontend")],
)
def test_launch_serves_selected_bundle_and_preserves_api_and_docs(
    frontend_root: Path, cli, flags: list[str], marker: str, prefix: str
) -> None:
    args = cli(*flags)
    app = Starlette(routes=[Route("/api/ping", lambda request: PlainTextResponse("backend"))])
    mount_frontend(app, frontend_root, legacy=not args.web_new)
    host = Starlette(routes=[Mount(prefix, app=app)]) if prefix else app
    with TestClient(host) as client:
        for path in ["/", "/projects/example"]:
            response = client.get(f"{prefix}{path}")
            assert response.status_code == 200
            assert response.text == marker
            assert "no-store" in response.headers["cache-control"]
        assert client.get(f"{prefix}/assets/main.js").text == f"console.log('{marker}')"
        favicon = client.get(f"{prefix}/static/docs/invoke-favicon-docs.svg")
        assert favicon.status_code == 200
        assert favicon.text == "<svg>docs favicon</svg>"
        assert client.get(f"{prefix}/static/missing.svg").status_code == 404
        assert client.get(f"{prefix}/api/ping").text == "backend"


def test_conflicting_frontend_flags_are_rejected(cli) -> None:
    with pytest.raises(SystemExit, match="2"):
        cli("--web-new", "--web-legacy")


@pytest.mark.parametrize(("package", "legacy"), [("web", False), ("webv1", True)])
def test_missing_bundle_preserves_docs_without_serving_the_other_ui(
    frontend_root: Path, package: str, legacy: bool
) -> None:
    (frontend_root.parent / package / "dist").rename(frontend_root.parent / "old-dist")
    app = Starlette()
    with pytest.raises(RuntimeError, match="dist"):
        mount_frontend(app, frontend_root, legacy=legacy)
    with TestClient(app) as client:
        assert client.get("/").status_code == 404
        assert client.get("/static/docs/invoke-favicon-docs.svg").text == "<svg>docs favicon</svg>"
