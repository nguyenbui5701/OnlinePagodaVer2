import { Vector3 } from 'three';
import type { LiveSettings } from './live-settings.ts';

export type CelestialPhase = Exclude<LiveSettings['celestial'], 'off'>;
export const moonDirection = new Vector3(.22, .42, -1).normalize();
export const moonAngularRadius = .022;
export const moonAngles = { crescent: 126, gibbous: 54, full: 0 } as const;

export function celestialUniforms(phase?: CelestialPhase) {
  const angle = (phase ? moonAngles[phase] : 0) * Math.PI / 180;
  return {
    moonDirection: { value: moonDirection.clone() },
    moonRadius: { value: Math.tan(moonAngularRadius) },
    moonLight: { value: new Vector3(Math.sin(angle), 0, Math.cos(angle)) },
  };
}

export const celestialShader = `
  uniform vec3 moonDirection;
  uniform vec3 moonLight;
  uniform float moonRadius;

  float starHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  vec3 celestial(vec3 ray, vec3 twilight) {
    float altitude = smoothstep(-.035, .65, ray.y);
    vec3 gradient = mix(twilight * .60, vec3(.012, .019, .057), altitude);
    vec3 night = gradient;
    vec2 grid = vec2((atan(ray.x, -ray.z) + 3.14159265) * (288.0 / 6.2831853),
      asin(clamp(ray.y,-1.0,1.0)) * 46.0);
    vec2 id = floor(grid);
    id.x = mod(id.x, 288.0);
    vec2 offset = vec2(starHash(id + 17.0), starHash(id + 63.0)) * .52 + .24;
    float variation = starHash(id + 92.0);
    float cluster = smoothstep(.12, .52, 1.0 - abs(dot(ray, normalize(vec3(.43,.76,.4)))));
    float radius = mix(.025,.091,pow(variation,5.0));
    float distanceToStar = length((fract(grid) - offset) * vec2(max(.45, sqrt(max(0.0, 1.0-ray.y*ray.y))),1.0));
    float feather = min(.072, length(fwidth(ray)) * 26.0);
    float star = (1.0 - smoothstep(radius*.31, radius+feather, distanceToStar)) * radius/(radius+feather);
    float gain = smoothstep(.27-.23*cluster,.51-.18*cluster,starHash(id + 173.0)) * mix(.11,.75,pow(variation,4.0));
    night += star * gain * smoothstep(.04,.29,ray.y) * mix(vec3(.62,.73,1.0),vec3(1.0,.86,.70),starHash(id+35.0));

    float forward = dot(ray,moonDirection);
    if (forward > .994) {
      vec3 right = normalize(cross(moonDirection,vec3(0.0,1.0,0.0)));
      vec3 up = cross(right,moonDirection);
      vec2 p = vec2(dot(ray,right),dot(ray,up)) / (forward * moonRadius);
      float d = length(p);
      float edge = max(fwidth(d),.002);
      float disc = 1.0-smoothstep(1.0-edge,1.0+edge,d);
      float light = dot(vec3(p,sqrt(max(0.0,1.0-dot(p,p)))),moonLight);
      float limb = smoothstep(-edge,edge,light);
      float halo = exp(-d*d*.23) * .039 * (.65+.35*moonLight.z) * (1.0-disc);
      float mare = .89 + .07*sin(p.x*11.0+p.y*7.0)*cos(p.y*7.0-p.x*3.0) + .04*sin(p.x*19.0-p.y*13.0);
      night = mix(night, gradient * 1.015 + limb * mare * vec3(1.6,1.35,1.06),disc);
      night += halo * vec3(.82,.71,.85);
    }
    return night;
  }
`;
