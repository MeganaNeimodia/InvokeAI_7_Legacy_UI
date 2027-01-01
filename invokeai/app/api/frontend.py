from pathlib import Path

from starlette.applications import Starlette

from invokeai.app.api.no_cache_staticfiles import NoCacheStaticFiles


def mount_frontend(app: Starlette, frontend_root: Path, *, legacy: bool = False) -> None:
    """Mount documentation assets before the catch-all SPA route, even when the UI is unbuilt.

    With `legacy`, the UI comes from the `webv1` package beside `frontend_root`. An unbuilt UI raises instead of falling
    back to the other one.
    """
    ui_root = frontend_root.parent / "webv1" if legacy else frontend_root
    app.mount("/static", NoCacheStaticFiles(directory=frontend_root / "static"), name="static")
    app.mount("/", NoCacheStaticFiles(directory=ui_root / "dist", html=True), name="ui")
