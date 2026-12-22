import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# dify_plugin monkey-patches ssl with gevent on import. Import it before any test
# module imports requests, as the plugin's main.py does at runtime.
import dify_plugin  # noqa: F401
