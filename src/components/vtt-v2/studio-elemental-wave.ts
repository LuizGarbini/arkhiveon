// Coordenadas em casas para o detalhe, distância normalizada para o tempo de viagem.
// As quatro variações reutilizam a mesma geometria recortada e a mesma máscara da cena.
export const ELEMENTAL_WAVE = /* glsl */ `
uniform int element;
uniform float waveSpeed, cellSize;

vec2 gradientSeed(vec2 p) {
	vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.xx + q.yz) * q.zy);
}

float mist(vec2 p) {
	vec2 cell = floor(p);
	vec2 t = fract(p);
	t = t*t*(3.0 - 2.0*t);
	return mix(
		mix(gradientSeed(cell).x, gradientSeed(cell+vec2(1,0)).x, t.x),
		mix(gradientSeed(cell+vec2(0,1)).x, gradientSeed(cell+vec2(1,1)).x, t.x),
		t.y
	);
}

// A diferença entre os dois sítios mais próximos delineia as fraturas no gelo.
vec2 icePlate(vec2 p) {
	vec2 cell = floor(p);
	vec2 xy = fract(p);
	float first = 8.0, second = 8.0, facet = 0.0;
	for(int i=-1; i<=1; i++) {
		for(int j=-1; j<=1; j++) {
			vec2 offset = vec2(float(i),float(j));
			vec2 seed = gradientSeed(cell+offset);
			vec2 delta = offset + 0.17 + 0.66*seed - xy;
			float d = dot(delta,delta);
			second = min(second,max(first,d));
			if(d < first) {
				first = d;
				facet = seed.x*0.55 + 0.45*abs(delta.y);
			}
		}
	}
	return vec2(second-first,facet);
}

vec4 elementalWave(vec2 local) {
	float d = length(local);
	float behind = progress * waveSpeed - d;
	float crest = exp(-abs(behind) * 16.0);
	float flash = exp(-d * 5.0) * (1.0 - smoothstep(0.04,0.36,progress));
	float fade = 1.0 - smoothstep(0.54,1.0,progress);
	vec2 p = local * clamp(radius/cellSize,1.5,12.0);
	vec3 tint;
	float intensity;
	if(element == 1) {
		// Desloca a turbulência no sentido da expansão, com brasas na esteira.
		vec2 flow = p * 2.1 - local / max(d,0.04) * progress * 2.8;
		float curl = mist(flow) * 0.69 + mist(flow*2.8 + 0.5*progress) * 0.31;
		float front = behind + (curl-0.5)*0.32;
		float heat = exp(-abs(front)*12.0);
		float embers = smoothstep(0.0,0.05,front) * (1.0-smoothstep(0.09,0.53,front));
		float tongues = smoothstep(0.25,0.80,curl + 0.18*sin(front*41.0 + curl*11.0));
		tint = mix(color*vec3(1.0,0.13,0.04),color,clamp(heat+0.65*tongues,0.0,1.0));
		tint = mix(tint,vec3(1.0,0.78,0.35),min(1.0,heat*heat+flash));
		intensity = flash + heat*0.85 + crest*0.22 + embers*(0.12+0.55*tongues);
	} else if(element == 2) {
		vec2 ice = icePlate(p * 2.15);
		float seam = 1.0 - smoothstep(0.008,0.085,ice.x);
		float growth = smoothstep(-0.022,0.03,behind+(ice.y-0.4)*0.095);
		float bloom = growth*(1.0-smoothstep(0.13,0.64,behind));
		tint = mix(color*vec3(0.34,0.61,1.0),color,ice.y);
		tint = mix(tint,vec3(1.0),min(0.92,seam*0.78+crest*0.48));
		intensity = crest*0.42 + bloom*(0.12 + ice.y*0.35 + seam*0.68) + flash*0.52;
	} else if(element == 3) {
		// Bordas angulares, bifurcações estáveis e um único pulso, sem estrobo.
		float angle = atan(local.y,local.x+0.000001);
		float kink = (mist(p*3.0)-0.5)*1.7 + (mist(p*10.0)-0.5)*0.8;
		float track = angle*6.0 + kink + progress*0.43;
		float arc = abs(sin(track))*max(0.17,d);
		float fork = abs(sin(track + 1.35*sin(11.0*d)))*max(0.17,d);
		float current = exp(-arc*73.0) + 0.47*exp(-fork*99.0);
		float glow = exp(-arc*14.0);
		float wake = smoothstep(-0.05,0.01,behind)*(1.0-smoothstep(0.04,1.41,behind));
		tint = mix(color,vec3(1.0),min(1.0,current*1.7+flash));
		intensity = flash + crest*0.29 + wake*(current+0.44*glow+0.035);
	} else {
		float echo = exp(-abs(behind - 0.17)*23.0);
		float swirl = sin(local.x*22.0 + progress*5.0)*cos(local.y*17.0 - progress*4.0);
		float threads = pow(0.5+0.5*cos(behind*61.0+swirl*3.0),4.0);
		float wake = smoothstep(0.0,0.08,behind)*(1.0-smoothstep(0.08,0.43,behind));
		tint = mix(color,vec3(1.0),min(0.85,crest*0.55+flash));
		intensity = crest*0.81 + echo*0.32 + flash + wake*(0.10+0.28*threads);
	}
	return vec4(tint,intensity*fade);
}
`;
