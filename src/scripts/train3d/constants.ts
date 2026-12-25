// ---------- scene dimensions (world units) ----------
export const FOV = 34;
export const GLASS_W = 2.05;
export const GLASS_H = 1.37; // 3:2
export const FRAME_T = 0.075;
export const FRAME_W = GLASS_W + FRAME_T * 2;
export const FRAME_H = GLASS_H + FRAME_T * 2;
export const HOLE_W = GLASS_W + 0.02;
export const HOLE_H = GLASS_H + 0.02;
export const PHOTO_W = GLASS_W + 0.08;
export const PHOTO_H = GLASS_H + 0.08;
export const WIN_Y = 0.30;
export const SPACING = 3;
export const PER_COACH = 6;
export const MARGIN = 1.2;
export const COACH_LEN = (PER_COACH - 1) * SPACING + FRAME_W + MARGIN * 2;
export const COACH_GAP = 0.95;
export const COACH_PITCH = COACH_LEN + COACH_GAP;
export const BODY_BOTTOM = -1.18;
export const BODY_SHOULDER = 1.3;
export const BODY_DEPTH = 2.2;
export const BODY_Z = -BODY_DEPTH / 2;
export const CROWN = BODY_SHOULDER + 0.48;
export const WHEEL_R = 0.36;
export const AXLE_Y = -1.45;

// The locomotive sits to the left of coach 0; its nose points to -X.
export const LOCO_FRONT = -16.3;
export const LOCO_WHEEL_R = 0.5;
/** Units per second the track runs under the train; wheels roll at the same speed. */
export const TRAVEL_SPEED = 1.9;
export const LOCO_AXLE_Y = -1.31;
export const LOCO_WHEELS = [-12.7, -11.5, -10.3, -9.1];
export const CRANK_R = 0.24;

