"""blender -b --factory-startup --python tools/ant_em_up/build.py -- anton|dotto [out.glb] [part,part]"""
import importlib
import os
import sys

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
sys.dont_write_bytecode = True
args = sys.argv[sys.argv.index('--') + 1:]
who = args[0]
out = args[1] if len(args) > 1 else os.path.join(here, '..', '..', 'games', 'ant_em_up', 'models', who + '.glb')
only = args[2].split(',') if len(args) > 2 else None
import rig  # noqa: E402
c = importlib.import_module(who)
rig.build(who, c.SKELETON, c.parts(), os.path.abspath(out), only)
