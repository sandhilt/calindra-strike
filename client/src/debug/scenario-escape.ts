import {
  AIRCRAFT_FALL_MIN_TICKS, CARD_IDS, CODE_RED_ALARM_TICKS, initialCodeRedState, initialSatelliteState, initialTurretsState, startSupplies,
  TICK_RATE, TURRET_HEAT_MAX, TURRET_JAM_TICKS,
  type AircraftKind, type BaseEscape, type CrashPhase, type CardItem, type CrashState, type MapDef, type TurretsState, type Vec3,
} from '@calindra-strike/shared';
import * as THREE from 'three';
import { EscapePropsView, type EscapePropsState } from '../game/render/base-escape-props.ts';
import { CrashWrecksView, HelicopterView, type HelicopterPose } from '../game/render/base-helicopter.ts';
import { TurretsView } from '../game/render/base-turrets.ts';
import { DogView } from '../game/render/base-dog.ts';
import type { QualityProfile } from '../game/render/quality.ts';

/** The **fuga** row: one moment of the escape held on the map, with everything that shows it. */
export type EscapeChoice = 'calm' | 'red' | 'broken' | 'fire' | 'takeoff';

export const ESCAPE_CHOICES: readonly { readonly v: EscapeChoice; readonly label: string }[] = [
  { v: 'calm', label: 'calmaria' },
  { v: 'red', label: 'código vermelho' },
  { v: 'broken', label: 'tudo quebrado' },
  { v: 'fire', label: 'explosão e quedas' },
  { v: 'takeoff', label: 'decolagem' },
];

export const parseEscape = (tag: string | null): EscapeChoice | null => ESCAPE_CHOICES.find((c) => c.v === tag)?.v ?? null;

/** A still needs no chance: every draw takes the middle of its range. */
const MIDDLE = (): number => 0.5;
/** The looks of a landing and a take-off, replayed in a loop: how long one lasts and how high it starts or ends (tuning values). */
const FLIGHT_SECONDS = 12;
const FLIGHT_HEIGHT_UNITS = 420;
/** Where the two aircraft of **explosão e quedas** lie: in the open yard, in view of the pad (tuning values). */
const WRECKS: Readonly<Record<AircraftKind, { readonly x: number; readonly z: number }>> = { jet: { x: -700, z: -1150 }, heli: { x: 700, z: 1150 } };

function crashAt(kind: AircraftKind, phase: CrashPhase, seconds: number): CrashState {
  return {
    kind, zone: 'base', phase, ...WRECKS[kind], yaw: 0.6, startX: 0, startY: 0, startZ: 0, elapsedTicks: Math.round(seconds * TICK_RATE),
    fallDurationTicks: AIRCRAFT_FALL_MIN_TICKS, warned: true, solid: true,
  };
}

function turretsOf(places: BaseEscape, choice: EscapeChoice): TurretsState {
  const rest = initialTurretsState(places.turrets);
  if (choice === 'calm') return rest;
  const armed = { wanted: true, armed: true, armTicks: 0 };
  const turrets = rest.turrets.map((turret, i) => (choice === 'broken' && i === 0
    ? { ...turret, heat: TURRET_HEAT_MAX, jam: 'cooling' as const, jamTicks: TURRET_JAM_TICKS }
    : { ...turret, live: true, heat: 40 }));
  return { consoles: { east: armed, west: armed }, turrets };
}

/** The helicopter of a choice, `seconds` after it was picked. */
export function explorerHelicopter(choice: EscapeChoice, pad: Vec3, seconds: number): HelicopterPose {
  const flight = Math.min(1, (seconds % (FLIGHT_SECONDS + 3)) / FLIGHT_SECONDS);
  switch (choice) {
    case 'calm':
      return { status: 'ok', rotorTarget: 0 };
    case 'red':
      return { status: 'landing', position: { ...pad, y: pad.y + FLIGHT_HEIGHT_UNITS * (1 - flight) ** 2 } };
    case 'broken':
      return { status: 'broken', rotorTarget: 0 };
    case 'fire':
      return { status: 'burning', stateSeconds: seconds % 35 };
    case 'takeoff':
      return { status: 'takeoff', position: { ...pad, y: pad.y + FLIGHT_HEIGHT_UNITS * flight ** 2 } };
  }
}

/** Where the explorer stands the dog: on S4, in front of its broken cage. It bites, runs or waits with the choice. */
const DOG_AT: Vec3 = { x: 0, y: -860, z: 110 };
const DOG_YAW_RAD = Math.PI + 0.7;
const DOG_POSE = { calm: 'idle', red: 'run', broken: 'bite', fire: 'run', takeoff: 'idle' } as const satisfies Record<EscapeChoice, string>;

/** Lays one card of each colour on the first of its spots, or on the second under `side` 1. */
export function showCardSpots(world: { setLyingCards(items: readonly CardItem[]): void }, map: MapDef, side = 0): void {
  const spots = map.access?.cardSpots ?? [];
  world.setLyingCards(CARD_IDS.flatMap((card) => {
    const seen = spots.map((spot, i) => ({ spot, i })).filter(({ spot }) => spot.card === card).at(side);
    return seen ? [{ card, seen: seen.i, at: seen.spot, holder: null }] : [];
  }));
}

export class ScenarioEscape {
  readonly group = new THREE.Group();
  private readonly turrets: TurretsView;
  private readonly helicopter: HelicopterView;
  private readonly wrecks: CrashWrecksView;
  private readonly props: EscapePropsView;
  private readonly dog: DogView;
  private readonly places: BaseEscape;
  private readonly choice: EscapeChoice;
  private readonly turretsState: TurretsState;
  private readonly propsState: Omit<EscapePropsState, 'eye'>;
  private seconds = 0;

  constructor(places: BaseEscape, choice: EscapeChoice, profile: QualityProfile) {
    this.places = places;
    this.choice = choice;
    this.turrets = new TurretsView(places.turrets, places.consoles, profile);
    this.helicopter = new HelicopterView(places.helicopterPad, profile);
    this.wrecks = new CrashWrecksView(profile);
    this.props = new EscapePropsView(places);
    this.dog = new DogView(undefined, profile);
    this.group.add(this.turrets.group, this.helicopter.group, this.wrecks.group, this.props.group, this.dog.group);
    this.turretsState = turretsOf(places, choice);
    this.propsState = {
      satellite: { ...initialSatelliteState(MIDDLE), ...(choice === 'broken' ? { status: 'down' as const, reason: 'storm' as const } : {}) },
      codeRed: { ...initialCodeRedState(), alarmTicks: choice === 'red' ? CODE_RED_ALARM_TICKS : 0 },
      firstZombieRisen: choice !== 'calm',
      supplies: startSupplies(places.partSpots, MIDDLE),
    };
  }

  update(dt: number, eye: Vec3): void {
    this.seconds += dt;
    const burning = this.choice === 'fire';
    this.turrets.update(this.turretsState, true, dt, eye);
    this.helicopter.update(explorerHelicopter(this.choice, this.places.helicopterPad, this.seconds), dt, eye);
    this.wrecks.update({ jet: burning ? crashAt('jet', 'burning', this.seconds % 45) : null, heli: burning ? crashAt('heli', 'burning', this.seconds % 45) : null }, dt, eye);
    this.props.update({ ...this.propsState, eye }, dt);
    this.dog.update({ pose: DOG_POSE[this.choice], position: DOG_AT, yaw: DOG_YAW_RAD, tick: Math.round(this.seconds * TICK_RATE) }, dt);
  }

  setQuality(profile: QualityProfile): void {
    this.turrets.setQuality(profile);
    this.helicopter.setQuality(profile);
    this.wrecks.setQuality(profile);
    this.dog.setQuality(profile);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.turrets.dispose();
    this.helicopter.dispose();
    this.wrecks.dispose();
    this.props.dispose();
    this.dog.dispose();
  }
}
