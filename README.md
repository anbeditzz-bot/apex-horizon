# APEX HORIZON — Open-World 3D Racing Desktop Game

Built with **Electron** + **Three.js (WebGL2)**.

## Features
- **8 Seamless Maps** (`1`–`8`): Downtown City, Underground Complex (multi-level neon cavern at `y = -20m`), Red-Rock Desert, Abandoned City, Alpine Ridge, Neon Harbor, Volcanic Caldera, and Arctic Glacier.
- **12 Custom-Spec Vehicles** (`TAB`/`G` Garage or `[` / `]` quick switch) with sculpted beveled `ExtrudeGeometry` bodies, glossy clearcoat paint, `APEX-01` plate, quad/twin hollow exhausts, glowing brake rotors, contact AO shadow, and distinct physics/drivetrain/engine sound profiles.
- **Controls**: `WASD` / Arrows drive & air pitch/yaw, `SPACE` jump (with coyote time & nitro airtime bonus), `SHIFT` nitro boost, `E` handbrake drift, `T` time of day, `C` camera views, `H` headlights, `R` reset, `M` mute, `F11` fullscreen.
- **Rendering Pipeline**: GPU `InstancedMesh` procedural foliage/props/containers/crosswalks/road studs, procedural PBR diffuse + normal + roughness + emissive maps, real-time `Reflector` planar reflections, selective `UnrealBloomPass` bloom, custom Fresnel GLSL volumetric light shafts & headlights, drifting FBM clouds, and per-biome GLSL color grading with speed/nitro chromatic aberration.

## Run Locally
```bash
npm install
npm start
```
Or double-click `Launch Game.bat` on Windows.
