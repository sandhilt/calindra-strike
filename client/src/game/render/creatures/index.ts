import type { Builder, Pose } from './rig.ts';
import * as octaCore from './octa-core.ts';
import * as multithread from './multithread.ts';
import * as bug from './bug.ts';
import * as daemon from './daemon.ts';
import * as rogueProcess from './rogue-process.ts';
import * as trojan from './trojan.ts';
import * as worm from './worm.ts';
import * as watchdog from './watchdog.ts';
import * as botnet from './botnet.ts';
import * as kernel from './kernel.ts';
import * as crawler from './crawler.ts';
import * as rootkit from './rootkit.ts';
import * as deadlock from './deadlock.ts';
import * as segfault from './segfault.ts';
import * as nullPointer from './null-pointer.ts';
import * as garbageCollector from './garbage-collector.ts';
import * as heisenbug from './heisenbug.ts';
import * as fiber from './fiber.ts';

/** One creature of the specimen tank: its English name, how it is built and how it moves. */
export interface Specimen {
  readonly name: string;
  build(b: Builder): void;
  animate(pose: Pose, t: number, hot: number): void;
}

/** In wire order: a round's specimen index picks one (`SPECIMEN_NAMES` in shared has the same names). */
export const SPECIMENS: readonly Specimen[] = [octaCore, multithread, bug, daemon, rogueProcess, trojan, worm, watchdog, botnet, kernel, crawler, rootkit, deadlock, segfault, nullPointer, garbageCollector, heisenbug, fiber];
