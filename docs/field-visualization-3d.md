# Field visualization in Crops and Crop Recommendation

The main Crops screen, recommendation screen and `/field-visualization/[fieldId]` use `FieldVisualization`. Crops displays the currently selected field. The component loads the registered field boundary, zones, current crop assignments and crop records from the authenticated API. Recommendations never change the rendered crop or write to the field.

`geometry.ts` projects GPS points to local metres. The field, zones and excluded areas retain their recorded polygons. Three.js draws an irregular flat shape with holes. No elevation data exists in the current API. The SVG fallback uses the same polygons when WebGL is unavailable. A missing boundary produces no invented geometry.

Only crops with current `planted` status generate plants. Planned and harvested entries, including `historical_crops`, do not. If no current crop is recorded, the zone is shown as unknown. Plant positions are illustrative and deterministic, clipped to their zones and excluded areas. The plant size is enlarged by a bounded factor of 1.5 to 5 for field-wide viewing; it is not a measured plant height or position. Each zone renders one visual representation of its current crop.

## Rendering and performance

- Procedural plants use three instanced meshes per species. A high-quality zone has at most 600 instances, with a global target budget of 2,200 across planted zones. Low quality uses a global target of 800.
- Tomato, corn, wheat, strawberry and sunflower use locally bundled, instanced GLB models at high quality. Each zone has at most 250 model instances and the global target is 500. A model-load error falls back to procedural plants. The two representations are never drawn together in one zone.
- Web rendering is on demand while wind is off. Device pixel ratio is capped at 1.5, antialiasing is disabled and the renderer requests a high-performance GPU. Wind is off by default. When enabled at high quality, a frame monitor can lower quality after sustained slow rendering.
- The budgets cap instance counts, not guaranteed frame time. Performance still depends on the device GPU, browser and field shape. The renderer does not have multiple mesh LODs or measured cross-device benchmarks.

The five GLBs are from the [Grab3D catalog](https://grab3d.com/developers/) with CC0 recorded in source metadata. Their respective sizes are 1.33, 1.19, 1.40, 1.30 and 1.72 MB. They load from the app bundle through Expo's asset resolver; no third-party model request occurs at runtime. Procedural profiles cover 25 FAO identifiers; unsupported crops use a visibly named generic profile. Add a new verified FAO mapping in `cropKind()` and a matching graphical profile in `FieldScene.tsx`.

## Verification

`geometry.test.ts` checks GPS projection, irregular boundaries, assignments, deterministic and denser placement, excluded areas, scale bounds, FAO matching and non-planted statuses. The Crops screen test checks that the current field visualization appears and that recommendations remain reachable. An authenticated browser check showed the selected real field on Crops. That real field had no current crop, so it correctly displayed bare ground. A synthetic local fixture showed densely planted tomato and corn zones without changing Supabase. These visual checks do not prove a specific frame rate on every device.

No backend schema change or Supabase migration is required for this visualization.
