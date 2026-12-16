// expo-gl reports a GPU failure when the context is created; the card then
// shows the zone list through its error boundary.
export default function canRender3D(): boolean {
  return true;
}
