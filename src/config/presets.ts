import {
  ApplianceCalculationMode,
  ApplianceCategory,
  WaterActivityCategory,
  WaterCalculationMode
} from "@/types/models";

export interface AppliancePreset {
  category: ApplianceCategory;
  label: string;
  exampleWatts: number;
  exampleStandbyWatts: number;
  defaultDailyHours: number;
  defaultOperatingDaysPerWeek: number;
  defaultDutyCycle: number; // 0..1
  defaultCalculationMode: ApplianceCalculationMode;
  defaultKwhPerCycle?: number;
  defaultAnnualLabelKwh?: number;
  typicalWattageRange: string;
  guidanceNote: string;
}

/**
 * Searchable preset library with editable example wattages.
 * Note: Preset wattages are illustrative examples only — verify nameplate ratings or measured consumption.
 */
export const APPLIANCE_PRESETS: AppliancePreset[] = [
  {
    category: "led_bulb",
    label: "LED Bulb (9W)",
    exampleWatts: 9,
    exampleStandbyWatts: 0,
    defaultDailyHours: 6,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "5W – 15W",
    guidanceNote: "Group identical bulbs using Quantity rather than creating separate records."
  },
  {
    category: "cfl_bulb",
    label: "CFL Bulb (18W)",
    exampleWatts: 18,
    exampleStandbyWatts: 0,
    defaultDailyHours: 6,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "11W – 24W",
    guidanceNote: "Replacing a 18W CFL with a 9W LED halves lighting consumption."
  },
  {
    category: "incandescent_bulb",
    label: "Incandescent Bulb (60W)",
    exampleWatts: 60,
    exampleStandbyWatts: 0,
    defaultDailyHours: 5,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "40W – 100W",
    guidanceNote: "High-priority LED replacement candidate (up to 85% savings)."
  },
  {
    category: "ceiling_fan",
    label: "Ceiling Fan (60W)",
    exampleWatts: 60,
    exampleStandbyWatts: 0,
    defaultDailyHours: 8,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "30W (BLDC) – 75W (AC)",
    guidanceNote: "BLDC ceiling fans draw ~28-35W vs 60-75W for conventional AC motors."
  },
  {
    category: "pedestal_fan",
    label: "Pedestal / Stand Fan (55W)",
    exampleWatts: 55,
    exampleStandbyWatts: 0,
    defaultDailyHours: 6,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "40W – 65W",
    guidanceNote: "Medium speed typically draws 15-25% less than max speed."
  },
  {
    category: "refrigerator",
    label: "Refrigerator (150W, 1/3 compressor duty cycle)",
    exampleWatts: 150,
    exampleStandbyWatts: 0,
    defaultDailyHours: 24,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1 / 3,
    defaultCalculationMode: "rated_duty_cycle",
    defaultAnnualLabelKwh: 438,
    typicalWattageRange: "90W – 220W rated",
    guidanceNote: "Virginia Tech Ext. 2901-9014 estimates compressor run-time at ~1/3 of plugged-in hours (or use Annual Energy Label kWh)."
  },
  {
    category: "freezer",
    label: "Deep Freezer (180W, 40% duty cycle)",
    exampleWatts: 180,
    exampleStandbyWatts: 0,
    defaultDailyHours: 24,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 0.4,
    defaultCalculationMode: "rated_duty_cycle",
    typicalWattageRange: "120W – 250W",
    guidanceNote: "Duty cycle depends on ambient kitchen temperature and door openings."
  },
  {
    category: "air_conditioner",
    label: "Air Conditioner (1200W Inverter / Split)",
    exampleWatts: 1200,
    exampleStandbyWatts: 3,
    defaultDailyHours: 5,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "700W (avg inverter) – 1800W (non-inverter)",
    guidanceNote: "Enter effective full-power hours or switch to Duty Cycle mode if modeling compressor cycling."
  },
  {
    category: "television",
    label: "LED Television (85W)",
    exampleWatts: 85,
    exampleStandbyWatts: 2,
    defaultDailyHours: 4,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "45W – 160W",
    guidanceNote: "Include standby wattage if kept on wall power overnight."
  },
  {
    category: "desktop_computer",
    label: "Desktop Computer (180W)",
    exampleWatts: 180,
    exampleStandbyWatts: 5,
    defaultDailyHours: 5,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "100W – 450W",
    guidanceNote: "Does not include external monitor unless grouped."
  },
  {
    category: "laptop",
    label: "Laptop Computer (50W average)",
    exampleWatts: 50,
    exampleStandbyWatts: 1,
    defaultDailyHours: 6,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "25W – 90W",
    guidanceNote: "Average draw during mixed work/charging is often 35–55W."
  },
  {
    category: "monitor",
    label: "Computer Monitor (30W)",
    exampleWatts: 30,
    exampleStandbyWatts: 1,
    defaultDailyHours: 6,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "20W – 60W",
    guidanceNote: "Auto-sleep lowers off-hours draw to <1W."
  },
  {
    category: "router",
    label: "Wi-Fi Router / ONT (12W, 24/7)",
    exampleWatts: 12,
    exampleStandbyWatts: 0,
    defaultDailyHours: 24,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "8W – 20W",
    guidanceNote: "Runs continuously (~8.6 kWh/month for 12W)."
  },
  {
    category: "rice_cooker",
    label: "Electric Rice Cooker (700W)",
    exampleWatts: 700,
    exampleStandbyWatts: 0,
    defaultDailyHours: 0.75,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "400W – 1000W",
    guidanceNote: "Active cooking takes ~30-45 mins; keep-warm mode draws ~40-60W."
  },
  {
    category: "electric_kettle",
    label: "Electric Kettle (1800W)",
    exampleWatts: 1800,
    exampleStandbyWatts: 0,
    defaultDailyHours: 0.25,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "per_cycle",
    defaultKwhPerCycle: 0.12,
    typicalWattageRange: "1500W – 2200W",
    guidanceNote: "Boiling 1L takes ~3-4 minutes (~0.11–0.13 kWh per cycle)."
  },
  {
    category: "washing_machine",
    label: "Washing Machine (500W / 0.45 kWh per wash)",
    exampleWatts: 500,
    exampleStandbyWatts: 2,
    defaultDailyHours: 0.8,
    defaultOperatingDaysPerWeek: 4,
    defaultDutyCycle: 1,
    defaultCalculationMode: "per_cycle",
    defaultKwhPerCycle: 0.45,
    typicalWattageRange: "350W – 2000W (with heater)",
    guidanceNote: "Cold-water front/top-load cycles use ~0.3–0.6 kWh/cycle; hot-water washes use 1.2–2.0 kWh."
  },
  {
    category: "iron",
    label: "Electric Iron (1200W)",
    exampleWatts: 1200,
    exampleStandbyWatts: 0,
    defaultDailyHours: 0.5,
    defaultOperatingDaysPerWeek: 4,
    defaultDutyCycle: 0.7,
    defaultCalculationMode: "rated_duty_cycle",
    typicalWattageRange: "1000W – 2200W",
    guidanceNote: "Thermostat cycles off once heated (~60–75% duty cycle)."
  },
  {
    category: "water_pump",
    label: "Domestic Water Pump (750W / 1 HP)",
    exampleWatts: 750,
    exampleStandbyWatts: 0,
    defaultDailyHours: 0.5,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "370W (0.5 HP) – 1100W (1.5 HP)",
    guidanceNote: "Check float switches for short-cycling or tank overflow losses."
  },
  {
    category: "water_heater",
    label: "Electric Water Heater / Geyser (2000W)",
    exampleWatts: 2000,
    exampleStandbyWatts: 0,
    defaultDailyHours: 0.5,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "1500W – 4500W (instant shower)",
    guidanceNote: "One of the highest power draw loads; timers reduce unnecessary reheating."
  },
  {
    category: "microwave_oven",
    label: "Microwave Oven (1100W)",
    exampleWatts: 1100,
    exampleStandbyWatts: 3,
    defaultDailyHours: 0.25,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "800W – 1500W input",
    guidanceNote: "Input power is typically 30–40% higher than rated microwave cooking output."
  },
  {
    category: "electric_oven",
    label: "Electric Baking Oven (2000W)",
    exampleWatts: 2000,
    exampleStandbyWatts: 0,
    defaultDailyHours: 1,
    defaultOperatingDaysPerWeek: 2,
    defaultDutyCycle: 0.65,
    defaultCalculationMode: "rated_duty_cycle",
    typicalWattageRange: "1500W – 3000W",
    guidanceNote: "Heating element cycles once cavity reaches target temperature."
  },
  {
    category: "induction_cooker",
    label: "Induction Cooker (1600W)",
    exampleWatts: 1600,
    exampleStandbyWatts: 1,
    defaultDailyHours: 1,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 0.75,
    defaultCalculationMode: "rated_duty_cycle",
    typicalWattageRange: "1000W – 2100W",
    guidanceNote: "Medium heat typically averages 800–1300W."
  },
  {
    category: "phone_charger",
    label: "Phone / Tablet Charger (18W)",
    exampleWatts: 18,
    exampleStandbyWatts: 0.2,
    defaultDailyHours: 2,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "5W – 65W",
    guidanceNote: "Group family phone chargers via Quantity."
  },
  {
    category: "cctv_system",
    label: "CCTV DVR + Cameras (45W, 24/7)",
    exampleWatts: 45,
    exampleStandbyWatts: 0,
    defaultDailyHours: 24,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "25W – 90W total system",
    guidanceNote: "Continuous 24/7 load (~32.4 kWh/month for 45W)."
  },
  {
    category: "ev_charger",
    label: "EV Home Charger (3300W / 7000W)",
    exampleWatts: 3300,
    exampleStandbyWatts: 4,
    defaultDailyHours: 2,
    defaultOperatingDaysPerWeek: 4,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "2200W – 7400W",
    guidanceNote: "Charging off-peak (22:30–05:30) can significantly save on ToU plans."
  },
  {
    category: "other",
    label: "Custom Electrical Device",
    exampleWatts: 100,
    exampleStandbyWatts: 0,
    defaultDailyHours: 2,
    defaultOperatingDaysPerWeek: 7,
    defaultDutyCycle: 1,
    defaultCalculationMode: "rated_hours",
    typicalWattageRange: "Custom",
    guidanceNote: "Specify nameplate watts, measured average power, or daily kWh."
  }
];

export interface WaterActivityPreset {
  category: WaterActivityCategory;
  label: string;
  mode: WaterCalculationMode;
  flowRateLpm: number;
  minutesPerUse: number;
  usesPerDay: number;
  litresPerUse: number;
  frequencyScope: "per_quantity" | "household_total";
  operatingDaysPerWeek: number;
  guidanceNote: string;
}

export const WATER_ACTIVITY_PRESETS: WaterActivityPreset[] = [
  {
    category: "showering",
    label: "Showering",
    mode: "flow_based",
    flowRateLpm: 8,
    minutesPerUse: 10,
    usesPerDay: 1,
    litresPerUse: 80,
    frequencyScope: "per_quantity",
    operatingDaysPerWeek: 7,
    guidanceNote: "EPA WaterSense showerheads use ≤7.6 L/min (2.0 gpm). Older heads run 9–12 L/min."
  },
  {
    category: "bathing",
    label: "Bucket Bathing / Tub",
    mode: "volume_based",
    flowRateLpm: 10,
    minutesPerUse: 5,
    usesPerDay: 1,
    litresPerUse: 45,
    frequencyScope: "per_quantity",
    operatingDaysPerWeek: 7,
    guidanceNote: "Typical bucket bath uses ~35–55 L per person."
  },
  {
    category: "toilet_flushing",
    label: "Toilet Flushing",
    mode: "volume_based",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 5,
    litresPerUse: 6,
    frequencyScope: "per_quantity",
    operatingDaysPerWeek: 7,
    guidanceNote: "Dual-flush/WaterSense toilets use 3–4.8 L per flush; older cisterns use 9–13 L."
  },
  {
    category: "hand_washing",
    label: "Hand Washing & Brushing",
    mode: "flow_based",
    flowRateLpm: 4.5,
    minutesPerUse: 1.5,
    usesPerDay: 4,
    litresPerUse: 7,
    frequencyScope: "per_quantity",
    operatingDaysPerWeek: 7,
    guidanceNote: "Turning tap off while soaping or brushing saves ~60%."
  },
  {
    category: "washing_dishes",
    label: "Washing Dishes",
    mode: "flow_based",
    flowRateLpm: 6,
    minutesPerUse: 8,
    usesPerDay: 2,
    litresPerUse: 48,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 7,
    guidanceNote: "Household total usage (set Quantity = 1 so household members aren't multiplied twice)."
  },
  {
    category: "washing_clothes",
    label: "Laundry / Washing Machine",
    mode: "volume_based",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 1,
    litresPerUse: 65,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 4,
    guidanceNote: "Front-loaders use ~45–60 L/load; top-loaders ~70–110 L/load."
  },
  {
    category: "cooking",
    label: "Cooking & Food Preparation",
    mode: "volume_based",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 1,
    litresPerUse: 20,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 7,
    guidanceNote: "Includes washing rice, vegetables, and boiling."
  },
  {
    category: "drinking_water",
    label: "Drinking Water",
    mode: "volume_based",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 1,
    litresPerUse: 2.5,
    frequencyScope: "per_quantity",
    operatingDaysPerWeek: 7,
    guidanceNote: "Includes RO filter waste ratio if applicable."
  },
  {
    category: "floor_cleaning",
    label: "Floor Mopping & House Cleaning",
    mode: "volume_based",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 1,
    litresPerUse: 25,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 3,
    guidanceNote: "Typically 2–3 buckets per cleaning day."
  },
  {
    category: "gardening",
    label: "Garden Watering",
    mode: "flow_based",
    flowRateLpm: 12,
    minutesPerUse: 12,
    usesPerDay: 1,
    litresPerUse: 144,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 4,
    guidanceNote: "Use flow calibration calculator with a 10L bucket to measure hose flow."
  },
  {
    category: "vehicle_washing",
    label: "Vehicle Washing",
    mode: "volume_based",
    flowRateLpm: 14,
    minutesPerUse: 15,
    usesPerDay: 1,
    litresPerUse: 60,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 1,
    guidanceNote: "Bucket washing uses ~40–60 L vs ~200+ L with a running hose."
  },
  {
    category: "outdoor_taps",
    label: "Outdoor Tap Use",
    mode: "flow_based",
    flowRateLpm: 8,
    minutesPerUse: 5,
    usesPerDay: 1,
    litresPerUse: 40,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 5,
    guidanceNote: "General outdoor rinsing and utility tap usage."
  },
  {
    category: "swimming_pool",
    label: "Pool Top-up",
    mode: "volume_based",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 1,
    litresPerUse: 150,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 2,
    guidanceNote: "Evaporation replacement and filter backwash."
  },
  {
    category: "water_tank_filling",
    label: "Overhead Tank Top-up (Net unaccounted buffer)",
    mode: "volume_based",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 1,
    litresPerUse: 50,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 7,
    guidanceNote: "Only track if tank overflows or is not already captured in end-use activities."
  },
  {
    category: "potential_leak",
    label: "Suspected Continuous Drip / Cistern Seepage",
    mode: "flow_based",
    flowRateLpm: 0.1,
    minutesPerUse: 1440,
    usesPerDay: 1,
    litresPerUse: 144,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 7,
    guidanceNote: "Even a 0.1 L/min toilet flapper seepage loses 144 L/day (4.3 m³/month)."
  },
  {
    category: "custom",
    label: "Custom Water Activity",
    mode: "volume_based",
    flowRateLpm: 6,
    minutesPerUse: 5,
    usesPerDay: 1,
    litresPerUse: 30,
    frequencyScope: "household_total",
    operatingDaysPerWeek: 7,
    guidanceNote: "Custom water usage estimate."
  }
];
