# First Take

An animation program where you direct instead of keyframe. Stage a scene, or have one staged, then drag people around and they walk, run, turn and jump in real time as you move them.

## Run it

```
cd director
npm start
```

Open http://127.0.0.1:5178. There is nothing to install. It needs Node and a browser with 3D graphics.

## How it works

- **Have a scene staged:** click First Take (top left) for six ready-made scenes, or type one in the box: "Two detectives talk on a wet street at night".
- **Move anyone:** drag them across the floor. Near is a walk, far is a run. Letting go sets a mark at the playhead, and they will get there on time.
- **Record a performance:** turn on Act it out, then drag, or drive with W A S D (Shift runs, J jumps). Everything you do is kept as a take.
- **Moves:** click Wave, Punch, Sit down and so on to perform it at the playhead. Drag the bar on the timeline to retime it.
- **Pose:** pull a hand, a foot or the hips. Click a small dot to turn one joint.
- **Cameras:** pick a framing under Cameras. It finds a side with a clear view and cuts to it. Through camera lets you operate it by hand.
- **Your own models:** Mine, then Add a .glb. Characters with Mixamo or Unreal mannequin bones get every move.
- **Export:** MP4, a still, or an animated .glb for Blender or Unreal.

There is no sound yet.

## Files

`js/motion.js` movement, `js/rig.js` skeletons and clips, `js/stage.js` the 3D stage, `js/staging.js` sets, scenes, shots and plain-word staging, `js/app.js` input, `js/ui.js` panels, `js/files.js` saving and export. `npm test` runs the tests. `tools/` rebuilds the models and pictures.

See [CREDITS.md](CREDITS.md) for the models and motion.
