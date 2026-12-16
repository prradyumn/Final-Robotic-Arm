# Brief: a realistic, rigged human arm for a teaching game (Blender → glTF)

You are building one 3D asset in Blender: a realistic adult human RIGHT arm, from the shoulder to the fingertips, with separate layers for skin, muscles, bones, joint cartilage and one nerve. It goes into a three.js web game for 14-year-old students. The game is about building a robot arm, and this human arm sits next to the robot's joints in a round close-up panel so students can compare them.

The game shows it at only 300–460 px wide, on low-end school laptops and phones. So it must be **anatomically correct, very readable at small size, and light**. Readability beats fine detail: clean shapes, clear separation between parts, no noisy micro-detail.

## 1. Who and what it looks like
- A strong, fit adult man of about 178 cm with warm medium-brown South Asian skin. He is the hero of the story (a former strongman), so the muscles are well defined but natural, not bodybuilder-extreme.
- Realistic proportions and surface forms. The look is a **museum anatomy model or medical illustration**: clean, calm, no gore, no blood, no hair, no tattoos, short clean nails.
- The arm comes with its shoulder region (deltoid, the top of the chest and back) so it doesn't look severed. That region fades away in the game; see the `fade` attribute in section 4.

## 2. Scale, units and rest pose (exact)
- Units: metres, real size. Apply all transforms (scale 1, rotation 0) before export.
- **Origin: the centre of the humeral head** (the shoulder's ball), at world (0, 0, 0).
- The rest pose is **pointing forward, seen from the side**. The arm points straight along **+X**, horizontal: the shoulder is flexed 90°, as if pointing at something in front of him.
  - The body is behind the arm, toward +Y. The camera looks from −Y (Blender Front view), so we see the outer side of his right arm (only a right arm fits this view with the thumb up and the palm toward the body), with the shoulder on the left of the frame and the hand on the right.
  - The forearm is in the neutral "handshake" position: **thumb up (+Z)**, palm facing +Y (toward the body).
  - The elbow is straight (0°), the wrist straight, the fingers relaxed and slightly curled.
- With this pose, **bending the elbow lifts the hand upward (+Z)** in the plane the camera sees. That is essential: it has to match the robot arm's side view.

Required measurements (±1 cm):

| Measurement | Value |
|---|---|
| Shoulder centre (humeral head) → elbow centre (middle of the trochlea axis) | 0.30 m |
| Elbow centre → wrist centre | 0.26 m |
| Wrist centre → middle fingertip | 0.19 m |
| Wrist centre → grip centre (middle of a bottle held in the fist) | 0.07 m |
| Biceps insertion (radial tuberosity) → elbow centre, along the forearm | 0.04–0.05 m |
| Circumferences, relaxed | upper arm ≈ 0.36 m, forearm ≈ 0.30 m, wrist ≈ 0.18 m |

## 3. Armature (custom, simple; do NOT ship Rigify output)
You may use a Rigify metarig to place joints, but deliver a plain armature with exactly these bones. Constraints, drivers and IK don't export to glTF, and the game drives the bones itself.

Names may use only letters, digits and `_`; no dots, because the glTF loader strips them.

| Bone | Parent | Head at | Movement (Blender local axis; + direction) |
|---|---|---|---|
| `clavicle` | — | near the sternum end of the collarbone | static (carries the shoulder region) |
| `upper_arm` | clavicle | shoulder centre (origin) | 3 DOF: X+ raises the arm up (flexion, toward +Z); Z+ swings it away from the body (toward −Y); Y = rotation about the arm's own long axis |
| `forearm` | upper_arm | elbow centre | 1 DOF hinge: **X+ = elbow flexion (hand goes up, +Z)**. Carries the ulna |
| `forearm_twist` | forearm | middle of the forearm | Y only (the game sets it to half of `radius_roll`, to spread skin twist) |
| `radius_roll` | forearm | radial head, at the elbow | Y only: forearm rotation (pronation/supination). The axis runs from the radial head to the head of the ulna at the wrist. Carries the radius and the hand |
| `hand` | radius_roll | wrist centre | 2 DOF: X+ = wrist flexion (palm side), Z = side-to-side (radial/ulnar deviation) |
| `thumb_1..3`, `index_1..3`, `middle_1..3`, `ring_1..3`, `pinky_1..3` | hand / previous segment | each knuckle | X+ = curl (flex) |

- Set the bone rolls so those axis rules are true, and test each one by rotating it. In the rest pose every bone's rotation is zero.
- Joint limits, for your test poses (the game clamps to these):

| Joint | Limits |
|---|---|
| Shoulder | flexion −50°…180°; away from the body 0°…180°; long-axis rotation −70°…90° |
| Elbow | 0°…145° flexion only (no backward bend past −5°) |
| Forearm | pronation 80°, supination 85° |
| Wrist | flexion 80°, extension 70°; radial 20°, ulnar 30° |
| Fingers | 0°…90° per joint |

## 4. Meshes (separate objects, exact names)
Each object below is its own mesh, skinned to the armature.

1. `ARM_skin`: the skin, one manifold mesh with clean quad topology, deforming well.
   - At elbow 145°: no collapse or candy-wrapper twist.
   - At full pronation: the twist is spread over `forearm_twist` and `radius_roll`.
   - Add a vertex-colour attribute named `fade`: 1.0 on the whole arm and deltoid, falling smoothly to 0.0 at the edges of the chest and back piece. The game uses it to dissolve the cut edge.
2. Bones, each a separate object, weighted 100% to one bone (rigid):
   - `BONE_clavicle`, `BONE_scapula`: the scapula shows the glenoid socket clearly.
   - `BONE_humerus`, weighted to upper_arm: a clear round head, the medial and lateral epicondyles, the trochlea and the capitulum.
   - `BONE_ulna`, weighted to forearm: the olecranon hook and the trochlear notch that wraps the trochlea.
   - `BONE_radius`, weighted to radius_roll: the radial head on the capitulum. It must visibly cross over the ulna in full pronation.
   - `BONE_hand`: 8 carpals (may be simplified but separate), 5 metacarpals and 14 phalanges, merged into one object, weighted per bone.
3. Cartilage caps on the joint surfaces, separate objects so the game can make them glow:
   - `CART_shoulder`: on the humeral head plus the glenoid.
   - `CART_elbow`: on the trochlea, capitulum and the notch.
   - `CART_radioulnar`: on the radial head and the distal radio-ulnar joint.
   - `CART_wrist`.
   - Material: pale bluish white.
4. Muscles, each a separate object with real origin and insertion points:
   - `MUS_deltoid`; `MUS_biceps` (two heads from the scapula, inserting on the radial tuberosity); `MUS_brachialis`; `MUS_triceps` (inserting on the olecranon); `MUS_forearm_flexors` and `MUS_forearm_extensors` (each group as one object).
   - Tendons are part of each muscle mesh, in a lighter, whiter material.
   - **Shape keys** (they export as morph targets):
     - `MUS_biceps`: `contract` (shorter and fatter, a peak).
     - `MUS_triceps`: `stretch` (longer and flatter).
     - `MUS_deltoid`: `contract`.
   - Keys at 1.0 should match the elbow at 120° / the arm raised. The game drives them from the joint angles.
5. `NERVE_ulnar`: one smooth tube, about 4 mm radius.
   - Route: from the neck side of the shoulder piece, through the armpit, down the inner upper arm, **behind the medial epicondyle (the "funny bone")**, down the little-finger side of the forearm, into the palm.
   - UVs: U runs 0 → 1 evenly from the neck to the hand; the game sends a light pulse along it.
6. `PROP_bottle`: a plain 500 ml water bottle, 6.5 cm across, 21 cm tall, no brand, parented to `hand` and placed at the grip centre for the `grip` pose.
7. Empties (exported as nodes): `J_shoulder`, `J_elbow`, `J_radioulnar`, `J_wrist`, `P_grip` (grip centre), `P_fingertip` (middle fingertip), `P_biceps_insert` (radial tuberosity). Each is parented to the bone that carries it.

## 5. Poses (as actions)
Make three short actions, keyframed on the bones (and the morphs where relevant):
- `rest`: one frame, the rest pose.
- `grip`: frame 1 fingers relaxed → frame 10 wrapped round the bottle.
- `fist`: frame 1 relaxed → frame 10 closed fist.

The game samples these; it never plays them on a loop.

## 6. Materials and textures (they must survive glTF export)
- Use only a Principled BSDF with image textures, which export to glTF. No procedural nodes in the final file: bake them.
- **Skin**:
  - Sculpt the details on a Multires copy and bake to the low-poly mesh in Cycles: base colour 2048 px, normal map 2048 px (pores, knuckle creases, wrist lines, a few soft forearm veins, tendons on the back of the hand), and an ORM map (R occlusion, G roughness, B metal = 0) at 1024 px.
  - Roughness about 0.45–0.6, never under 0.3.
  - Keep the colour warm and even, with natural redder knuckles and elbow and slightly lighter palms.
- **Bones**: ivory (#E8DCC4 area), with baked AO and a subtle porous normal map, all bones on one 1024 atlas.
- **Muscles**: deep red-brown with a fibre-direction normal map; tendons off-white. One 1024 atlas.
- **Cartilage**: flat pale blue-white, no texture.
- **Nerve**: flat pale yellow, no texture.
- **Bottle**: clear-ish blue plastic, no texture.

## 7. Budget (hard limits)
| Part | Triangles |
|---|---|
| `ARM_skin` | ≤ 14,000 (the hand may use half) |
| All bones | ≤ 8,000 |
| All muscles | ≤ 6,000 |
| Cartilage + nerve + bottle | ≤ 2,000 |

- **Total ≤ 30,000 triangles**, at most 4 bone influences per vertex, at most 12 materials.

## 8. Tools and sources (commercial product: licences matter)
- **Base mesh: MPFB 2** (the free MakeHuman plugin for Blender; the human assets it makes are CC0).
  - Make a fit, muscular adult male with warm brown skin.
  - Keep only the right arm, shoulder and the near part of the chest/back; delete the rest.
  - Retopologise if the topology is poor for a 145° elbow.
- Sculpt and bake: Blender's own Multires, Sculpt mode and Cycles bake. Paid add-ons (Quad Remesher, SimpleBake) are optional; don't depend on them.
- Bones and muscles: model them yourself from reference. Gray's Anatomy plates (public domain) are fine as reference.
  - **Do not import meshes from Z-Anatomy or BodyParts3D**: they are CC BY-SA, which we can't use in this product. Use them as visual reference only.
- Textures: only CC0 (Poly Haven, ambientCG) or your own.
- List every source in `CREDITS.txt`.

## 9. Export
- File → Export → glTF 2.0 (.glb). Include: selected objects (the armature and all the meshes above), +Y up, apply modifiers, skinning, shape keys, animations (actions as separate clips), custom properties.
- Textures as WEBP if your Blender version offers it, otherwise PNG.
- **Don't compress** (no Draco). We run our own compressor (gltfpack, meshopt) afterwards.
- Check it with the Khronos glTF Validator (0 errors) and open it in https://gltf-viewer.donmccurdy.com to confirm:
  - the skin bends with the bones;
  - the shape keys work;
  - the three actions play;
  - every object name above is present, unchanged.

## 10. Deliver
1. `human_arm.blend`, with textures packed.
2. `human_arm_raw.glb`.
3. `arm_measure.json`, measured from the final file in metres:
   - the five distances in section 2;
   - `P_grip` distance from the shoulder centre with the arm in rest pose;
   - `P_grip` distance from the shoulder centre with the upper arm hanging straight down and the elbow at 90° (forearm horizontal);
   - the bottle weight in newtons (500 g → 4.9 N).
4. A **pose sheet** (PNG, 1600 px wide).
   - Front view (camera at −Y, orthographic). Three columns: **skin**, **X-ray** (skin at 15% opacity, bones and cartilage solid), **muscles** (skin hidden, muscles over bones).
   - Rows:
     - rest;
     - elbow 90°;
     - elbow 145°;
     - shoulder flexion 150°;
     - shoulder 90° away from the body;
     - shoulder long-axis rotation ±60°;
     - full pronation (the radius must cross the ulna);
     - full supination;
     - wrist flexion and extension;
     - `grip` with the bottle;
     - arm hanging down, elbow 90°, gripping the bottle.
5. `CREDITS.txt`.

## 11. Before you call it done, check
- The ball-and-socket at the shoulder, the hinge at the elbow and the radius rolling over the ulna are each obvious in the X-ray column, even when the sheet is shrunk to 400 px.
- At 400 px wide the arm still reads as a real, healthy arm: no lumps, seams, stretched textures or shading artefacts at the elbow or wrist.
- The elbow can't bend backward past −5°, and no pose in the sheet breaks a joint limit.
- The triangle total and the material count are within budget; all names are exact.
