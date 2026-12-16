import { Lightformer } from '@react-three/drei/core/Lightformer';

/**
 * Soft boxes and light strips around the machine. The large boxes give the white clearcoat
 * and the tinted glass believable highlights. After a change here, bake the picture again:
 * see <StudioBaker>.
 */
export const StudioLights = () => (
  <>
    <Lightformer intensity={2.8} position={[0, 7, 3]} rotation-x={Math.PI / 2} scale={[16, 4, 1]} color="#ffffff" />
    {/* Narrow strips: long crisp highlights along the boom, cylinders and black parts */}
    <Lightformer intensity={5} position={[0, 4.2, 8]} scale={[18, 0.5, 1]} color="#ffffff" />
    <Lightformer intensity={4} position={[0, 4.6, -8]} rotation-y={Math.PI} scale={[18, 0.6, 1]} color="#dcebff" />
    <Lightformer intensity={1.1} position={[0, 1.8, 9]} scale={[16, 2.4, 1]} color="#f4f1ea" />
    <Lightformer intensity={1.1} position={[-9, 2, 0]} rotation-y={Math.PI / 2} scale={[12, 2.5, 1]} color="#a9d4ff" />
    <Lightformer intensity={1.0} position={[9, 2, -2]} rotation-y={-Math.PI / 2} scale={[12, 2.5, 1]} color="#ffd9a0" />
    <Lightformer intensity={0.5} position={[0, -3, 0]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} color="#2c3036" />
  </>
);
