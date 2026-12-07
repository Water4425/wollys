// Cars on the street and parking in front of the store.
//
// Traffic drives both ways along the street: towards -x in the lane next to the store, towards +x in
// the far lane. Parking spaces are bays along the curb in front of the lot. A customer who comes by
// car drives up in the near lane, pulls into a free bay, gets out, shops, walks back and drives off.
//
// These methods are mixed into Game (see the end of engine.js); `this` is the Game.

import { DOOR_X, LOT_D, LOT_W, PARKING } from './catalog.js';

export const LANE_NEAR = LOT_D + 4.3; // cars going towards -x
export const LANE_FAR = LOT_D + 6.4; // cars going towards +x
export const BAY_Z = LOT_D + 3.35; // parked cars, along the curb
export const BAY_W = 2.8;
const EDGE = 18; // cars appear and vanish this far beyond the lot
const GAP = 4; // metres kept to the car in front
const CAR_COLORS = ['#c0392b', '#2e86de', '#f1c40f', '#27ae60', '#ecf0f1', '#34495e', '#8e44ad', '#e67e22', '#7f8c8d'];

/** The x of parking bay i: starting just right of the door, going right. */
export function bayX(i) {
  return DOOR_X + 1.6 + BAY_W / 2 + i * BAY_W;
}

export const trafficMethods = {
  buyParking() {
    const s = this.s;
    if (!this.isOpen || s.parking >= PARKING.max) return false;
    if (s.cash < PARKING.price) {
      this.notify('toast.noCash', {}, 'bad');
      return false;
    }
    s.cash = Math.round((s.cash - PARKING.price) * 100) / 100;
    s.parking++;
    this.log('ledger.parking', -PARKING.price);
    this.notify('toast.parkingBought');
    this.changed();
    return true;
  },

  freeBay() {
    for (let i = 0; i < this.s.parking; i++) if (!this.rt.cars.some((c) => c.bay === i)) return i;
    return null;
  },

  newCar(dir, extra = {}) {
    const car = {
      id: `car${this.rt.nextCid++}`,
      dir, // -1: near lane, towards -x; +1: far lane, towards +x
      x: dir < 0 ? LOT_W + EDGE : -EDGE,
      z: dir < 0 ? LANE_NEAR : LANE_FAR,
      heading: dir < 0 ? -Math.PI / 2 : Math.PI / 2,
      speed: PARKING.carSpeed,
      state: 'drive',
      bay: null,
      color: CAR_COLORS[Math.floor(this.random() * CAR_COLORS.length)],
      ...extra,
    };
    // do not appear on top of another car
    const blocked = this.rt.cars.some((c) => c.dir === dir && c.state === 'drive' && Math.abs(c.x - car.x) < GAP + 1);
    if (blocked) return null;
    this.rt.cars.push(car);
    return car;
  },

  /** A customer may come by car when a bay is free; returns true when a car is on its way. */
  tryCarArrival() {
    if (!this.s.parking || this.random() >= PARKING.carShare) return false;
    const bay = this.freeBay();
    if (bay === null) return false;
    return !!this.newCar(-1, { bay, state: 'arrive' });
  },

  /** The car ahead in the same lane (driving the same way), if any. */
  carAhead(car) {
    let best = null;
    for (const c of this.rt.cars) {
      if (c === car || c.dir !== car.dir || (c.state !== 'drive' && c.state !== 'arrive')) continue;
      const d = (c.x - car.x) * car.dir;
      if (d > 0 && (!best || d < best.d)) best = { c, d };
    }
    return best;
  },

  updateTraffic(dt) {
    if (this.random() < (PARKING.trafficPerHour / 60) * dt) this.newCar(this.random() < 0.5 ? -1 : 1);
    for (const car of [...this.rt.cars]) {
      if (car.state === 'drive' || car.state === 'arrive') {
        const stopAt = car.state === 'arrive' ? bayX(car.bay) : null;
        let v = PARKING.carSpeed;
        const ahead = this.carAhead(car);
        if (ahead) v = Math.min(v, Math.max(0, (ahead.d - GAP) * 1.5));
        if (stopAt !== null) v = Math.min(v, Math.max(0.6, Math.abs(stopAt - car.x) * 1.2));
        car.speed = v;
        let step = v * dt;
        if (stopAt !== null && Math.abs(stopAt - car.x) <= step) {
          car.x = stopAt;
          car.state = 'park';
          car.t = 0;
          continue;
        }
        car.x += car.dir * step;
        if (car.x < -EDGE - 2 || car.x > LOT_W + EDGE + 2) this.rt.cars = this.rt.cars.filter((c) => c !== car);
      } else if (car.state === 'park' || car.state === 'unpark') {
        // slide sideways between the lane and the bay, turning a little
        car.t = Math.min(1, car.t + dt / 0.8);
        const k = car.state === 'park' ? car.t : 1 - car.t;
        car.z = LANE_NEAR + (BAY_Z - LANE_NEAR) * k;
        car.heading = -Math.PI / 2 + Math.sin(car.t * Math.PI) * 0.35 * (car.state === 'park' ? 1 : -1);
        car.x -= car.state === 'unpark' ? 0.8 * dt : 0.3 * dt;
        if (car.t < 1) continue;
        car.heading = -Math.PI / 2;
        if (car.state === 'park') {
          car.state = 'parked';
          this.spawnCustomer({ car });
          if (!this.rt.customers.some((c) => c.carId === car.id)) this.driveOff(car); // changed their mind
        } else {
          car.state = 'drive';
          car.bay = null;
        }
      }
    }
  },

  /** The customer is back at the car: pull out and drive away. */
  driveOff(car) {
    if (!car || car.state !== 'parked') return;
    car.state = 'unpark';
    car.t = 0;
  },

  carOf(c) {
    return c.carId ? this.rt.cars.find((x) => x.id === c.carId) ?? null : null;
  },
};
