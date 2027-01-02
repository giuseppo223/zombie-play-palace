<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep PC, touch, and PlayStation controller input as explicit control modes so their UI and aiming behavior never overlap.
- Casual co-op uses one capped-rate Realtime channel per room; the creator coordinates zombies, gates and shared progression, while each browser owns its player's inventory and movement.
- Room admission uses a locked database RPC with expiring capability-token membership so concurrent joins cannot exceed the party limit; table data is not directly public.
- Boss archetypes are defined in a browser-safe module; the room creator runs their abilities and broadcasts their visual state so co-op guests do not simulate duplicate attacks.
- Append new courtyard zone and gate ids to the shared layout, and include them in zone lookup, spawning and reachability, to preserve existing co-op identifiers.
- Keep rare-weapon definitions and hit planning in a browser-safe shared module so solo and creator-resolved guest shots apply the same powers; rare entries use lower mystery-box weights.
- Resolve automatic Pack-a-Punch powers through the shared weapon-power module for both local definitions and creator-resolved guest hits; this prevents solo/co-op ability drift.
- Use shared organic and rounded geometry for procedural character bodies and equipment when CC0 model downloads are unavailable; keep physics unchanged and repeated city detail instanced.
- Mark the canvas parent with data-scene-ready from its frame callback so graphics verification waits for a rendered scene.
- Keep perspective preferences and camera-rig settings in a browser-safe local module, independent of input modes and room state, so every player chooses their own view.
- Vertical-look preferences and pitch limits live in the local perspective module; all explicit input modes feed the same pitch stepper, keeping sign conventions consistent.
- Apply the locally saved sensitivity through the shared look-delta function on both axes and all input modes to preserve consistent scaling.
- Keep seeded tunnel footprints, ramp height sampling and vertically bounded colliders in the browser-safe tunnel layout module; player, camera, zombie and network positions retain Y so underground rooms do not interfere with street traversal.
- Dev-only `?tunnel=1|2&room=1..6` places the player at that entrance or room after a normal menu start; `data-player-height` reports actual ramp descent for graphical checks.
- Derive tunnel rendering, street cutouts and ramp collision widths from shared layout dimensions; mismatched openings leave holes or block traversal.
- Keep configurable PC and standard gamepad bindings in the browser-safe controls module and execute discrete actions through one shared dispatcher; remapping must never depend on synthetic keyboard events.
