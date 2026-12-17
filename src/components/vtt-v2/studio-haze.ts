/** Ruído suave em GLSL, partilhado pelas névoas da mesa. */
export const studioHaze = /* glsl */ `
	float hash(vec2 p) {
		vec3 v = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
		v += dot(v, v.yzx + 33.33);
		return fract((v.x + v.y) * v.z);
	}
	float haze(vec2 p) {
		vec2 i = floor(p);
		vec2 f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(
			mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
			mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y
		);
	}
`;
