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
export const BODY_DEPTH = 1.55;
export const ROOF_RISE = 0.48;
export const CROWN = BODY_SHOULDER + ROOF_RISE;
export const WHEEL_R = 0.36;
export const AXLE_Y = -1.45;
export const LOAD_RADIUS = 2;
export const EVICT_RADIUS = 2;

// Locomotive + tender sit to the left of coach 0 (front faces -X).
export const TENDER_LEN = 2.45;
export const TENDER_RIGHT = -0.55;
export const TENDER_LEFT = TENDER_RIGHT - TENDER_LEN;
export const TENDER_CX = (TENDER_LEFT + TENDER_RIGHT) / 2;
export const CAB_LEN = 0.95;
export const CAB_RIGHT = TENDER_LEFT - 0.45;
export const CAB_CX = CAB_RIGHT - CAB_LEN / 2;
export const BOILER_R = 0.78;
export const BOILER_Y = 0.55;
export const BOILER_Z = -0.74;
export const CAB_LEFT = CAB_RIGHT - CAB_LEN;
export const BOILER_LEN = 2.75;
export const BOILER_LEFT = CAB_LEFT - BOILER_LEN;
export const LOCO_AXLE_Y = -1.32;
export const LOCO_WHEELS = [-6.65, -5.6, -4.55];

export const DUST_TILE = 60;
