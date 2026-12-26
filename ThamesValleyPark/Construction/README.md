# Construction and publication

The native scene and the website are usable as checked in. The steps below are for changing the model. Keep a copy of any hand edits to the master before rebuilding. The assembly script replaces its output file.

## Coordinate system

The local origin is British National Grid 474700 E, 174200 N, at 42 m above Ordnance Datum Newlyn. One unit is one metre. In Blender, X points east, Y points north and Z points up. Three.js rotates the root about X by −90°. A site point `[x, y, z]` therefore becomes `[x, z, -y]` in web coordinates.

[Data](Data/README.md) contains the fixed OpenStreetMap and Environment Agency survey inputs. The five footprints and heights are the basis of the geometry. Repeated bays, inferred returns and planting are adjusted against the [drawings and photo references](../References/Sources.csv). The neighbourhood and city are deliberately less detailed than the offices.

## Build the native master

Use Blender 4.5 LTS, Git LFS and a separate Python 3.12 environment. Fetch Git LFS objects first. The Python versions in [requirements.txt](requirements.txt) match the construction environment. Small ancillary labels use Noto Sans and Noto Sans Display when installed. The Microsoft lettering is already outlined in `Data/raceway.json`.

From this folder on Linux or macOS, with Blender on your path, run

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt

python campus.py
python terrain.py
python facades.py
python civil.py
python lake.py
python sprays.py
python trees.py
python traffic.py
python city.py
python lodge.py
python gateway.py
python driving.py
python check_paths.py

blender -b --factory-startup -P stage.py -- --validate --out ../Thames_Valley_Park.blend
blender -b --factory-startup -P render.py
```

A separate environment with the official `bpy` 4.5.18 Python wheel can also run the two Blender scripts. For example, use that interpreter with `stage.py -- --validate --out ../Thames_Valley_Park.blend`. The two Python environments can use different NumPy versions. The last command, `render.py` with no frames specified, checks the packed scene and exits.

The build writes intermediate meshes to `.work`. Run the steps in order after a clean checkout. Regenerating the project does not contact ElevenLabs, download brand files or require a live weather feed. The packed cue is [Thames Reach](../Assets/Audio/Thames-Reach.wav), 48 kHz stereo, exactly 2,160,000 sample frames.

## Make a change

| Files | Responsibilities |
| --- | --- |
| `sitegrid.py`, `campus.py`, `terrain.py` | Office coordinate frames, roads, paths, terrain, surface heights and kerbs |
| `facades.py`, `lettering.py`, `palette.py` | Individual elevations, roof details, raised signs and shared finishes |
| `civil.py`, `lake.py`, `city.py` | Site furniture, links, water, fountain and surrounding buildings |
| `trees.py`, `sprays.py` | Tree varieties, the belt of trees beside the lodge, shrubs, branch textures and placement |
| `gateway.py`, `railings.py` | SG-1, its gravel apron, the diamond-section timber rail and road markings |
| `lodge.py`, `driving.py`, `traffic.py` | The two independent arm pivots, vehicle swept paths, stops and low-volume traffic |
| `views.py`, `animate.py` | Six bookmarks, overview, lodge cameras, nine paired camera moves and synchronised audio |
| `stage.py`, `finishes_blender.py` | Native collections, Geometry Nodes, linked objects, lighting, shaders and packing |

The gate routes are sampled at 20 Hz. Each car brakes to a stop, waits 0.81 seconds and stays stationary for the 1.71-second lift. It moves off after a further 0.22 seconds. Closing begins 0.51 seconds after the rear of the car clears by at least 1.06 m. The descent lasts 2.05 seconds. The 126-second daytime circuit has its own timing. In the 90-second cinematic circuit the identical cars are 45 seconds apart, so the cut loops smoothly. The short gate study in the viewer repeats both passages for inspection.

## Refresh the website

Run the construction steps first so the terrain, routes, lamp and gate metadata are available. The exporter reads geometry and named placements from the packed master at frame 1, before the optional bevel modifiers. Preserve the custom object fields and material names when editing by hand.

```sh
blender -b --factory-startup -P read_blend.py
python occlusion.py
python maps.py
python woodland.py
python publish_geometry.py
```

The `campus`, `landscape` and `reading` bundles use gzip and a small directory of typed arrays. Geometry and camera data remain in site coordinates. The browser unpacks these arrays in workers. It chooses a subset of each mesh according to distance and screen size. The projected tree library has separate coverage for leaves and dormant wood. The WebGL shaders and the software renderer use the same palette, source meshes and motion data.

For new bookmark images only, run

```sh
blender -b --factory-startup -P render.py -- --dest ../Renders/Bookmarks --width 1752 --samples 18 --frames -1
blender -b --factory-startup -P render.py -- --dest ../Renders/Bookmarks --width 2080 --samples 24 --frames -2 -3 -4 -5 -6 -7
python stills.py
```

The entrance still retains the photograph’s 4:3 aspect. The six bookmarks and the overview are different from the moving cameras. The website runs the camera moves directly in the browser.

## Web development and tests

From the repository root, serve `docs` locally. The checked-in renderer and Three.js bundle need no compilation. To rebuild the Three.js bundle with Node 22 or newer, run `npm ci --prefix WebTools` and `npm run vendor --prefix WebTools`. To rebuild the 3D software path install `ziglang==0.13.0` in the active Python environment, then run `npm run portable --prefix WebTools`. It is compiled from [portable.c](../../WebTools/portable.c) without external imports.

The viewer detects graphics support automatically. Add `?graphics=portable` to use software rendering, `?graphics=balanced` to try the mobile WebGL settings or `?graphics=high` for the larger shadow and reflection maps. The `weather` parameter accepts `day`, `sunset`, `night`, `rain`, `mist`, `snow` and `live`. Combine them with a camera fragment, for example `?weather=mist#lodge`.

```sh
node --test tests/site.mjs
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py --loop
```

The browser test starts a temporary local HTTP server, checks the controls and watches one complete music and camera cycle. It can also run against an existing server with `--url`. The test writes no movie.

## Publish on GitHub Pages

The editable site lives in [docs](../../docs) on `main`. GitHub Pages serves the root of the `gh-pages` branch, which contains only the contents of that directory. The domain is in [CNAME](../../docs/CNAME). The native scene and source HDR images use Git LFS outside the published site.

After testing and pushing your changes to `main`, run the following from the repository root in a POSIX shell. This publishes the committed site directly from Git, leaves your working tree untouched and skips publication when the site is unchanged.

```sh
(
  set -eu
  git fetch origin refs/heads/main:refs/remotes/origin/main refs/heads/gh-pages:refs/remotes/origin/gh-pages
  revision=$(git rev-parse origin/main)
  site=$(git rev-parse "$revision:docs")
  previous=$(git rev-parse origin/gh-pages)
  if [ "$site" != "$(git rev-parse "$previous^{tree}")" ]; then
    next=$(git commit-tree "$site" -p "$previous" -m "Publish viewer from $revision")
    git push origin "$next:refs/heads/gh-pages"
  fi
)
```

Check [Pages deployments](https://github.com/guygregory/tvp-astra/actions/workflows/pages/pages-build-deployment) and run `python tests/browser.py --url https://tvpastra.guygregory.com/ --loop` once deployment has finished.
