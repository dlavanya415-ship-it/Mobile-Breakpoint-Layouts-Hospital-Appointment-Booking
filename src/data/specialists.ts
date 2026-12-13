export type DepartmentId =
  | 'all'
  | 'Cardiology'
  | 'Orthopedics'
  | 'Neurology'
  | 'Pediatrics'
  | 'Internal Medicine'
  | 'Dermatology';

export interface Specialist {
  id: string;
  name: string;
  credentials: string;
  department: Exclude<DepartmentId, 'all'>;
  subspecialty: string;
  campusWing: string;
  yearsExperience: number;
  languages: string[];
  portraitUrl: string | null;
  monogram: string;
  supportsTelehealth: boolean;
  baseSlots: string[];
}

export const DEPARTMENTS: readonly DepartmentId[] = [
  'all',
  'Cardiology',
  'Orthopedics',
  'Neurology',
  'Pediatrics',
  'Internal Medicine',
  'Dermatology',
];

export const HERO_PAVILION_IMAGE = '/src/assets/images/hospital_pavilion_hero_1797140969466.jpg';

export const SPECIALISTS: readonly Specialist[] = [
  {
    id: 'dr-elizabeth-reed',
    name: 'Dr. Elizabeth Reed',
    credentials: 'MD, FACC',
    department: 'Cardiology',
    subspecialty: 'Preventive Cardiology & Echocardiography',
    campusWing: 'East Wing · Suite 310',
    yearsExperience: 14,
    languages: ['English', 'French'],
    portraitUrl: '/src/assets/images/doctor_elena_rostova_1797140969828.jpg',
    monogram: 'ER',
    supportsTelehealth: true,
    baseSlots: ['08:30 AM', '09:15 AM', '10:30 AM', '11:45 AM', '01:30 PM', '02:45 PM', '04:00 PM'],
  },
  {
    id: 'dr-kenji-tanaka',
    name: 'Dr. Kenji Tanaka',
    credentials: 'MD, FAAOS',
    department: 'Orthopedics',
    subspecialty: 'Spine & Sports Joint Reconstruction',
    campusWing: 'Surgical Pavilion · Suite 204',
    yearsExperience: 12,
    languages: ['English', 'Japanese'],
    portraitUrl: '/src/assets/images/doctor_marcus_chen_1797140971140.jpg',
    monogram: 'KT',
    supportsTelehealth: false,
    baseSlots: ['08:00 AM', '09:00 AM', '10:15 AM', '01:00 PM', '02:15 PM', '03:30 PM'],
  },
  {
    id: 'dr-amara-okafor',
    name: 'Dr. Amara Okafor',
    credentials: 'MD, PhD',
    department: 'Neurology',
    subspecialty: 'Headache Medicine & Neurodiagnostics',
    campusWing: 'Neurosciences Floor · Suite 420',
    yearsExperience: 16,
    languages: ['English'],
    portraitUrl: '/src/assets/images/doctor_amara_okafor_1797140970666.jpg',
    monogram: 'AO',
    supportsTelehealth: true,
    baseSlots: ['09:00 AM', '10:00 AM', '11:15 AM', '01:45 PM', '03:00 PM', '04:15 PM'],
  },
  {
    id: 'dr-alejandro-rodriguez',
    name: 'Dr. Alejandro Rodriguez',
    credentials: 'MD, FAAP',
    department: 'Pediatrics',
    subspecialty: 'Adolescent Wellness & Developmental Care',
    campusWing: 'Family Center · Suite 112',
    yearsExperience: 10,
    languages: ['English', 'Spanish'],
    portraitUrl: '/src/assets/images/doctor_julian_alvarez_1797140972483.jpg',
    monogram: 'AR',
    supportsTelehealth: true,
    baseSlots: ['08:30 AM', '09:30 AM', '10:45 AM', '11:30 AM', '02:00 PM', '03:15 PM', '04:30 PM'],
  },
  {
    id: 'dr-priya-nair',
    name: 'Dr. Priya Nair',
    credentials: 'MD, FACP',
    department: 'Internal Medicine',
    subspecialty: 'Complex Primary Care & Metabolic Health',
    campusWing: 'North Pavilion · Suite 108',
    yearsExperience: 11,
    languages: ['English', 'Malayalam', 'Hindi'],
    portraitUrl: null,
    monogram: 'PN',
    supportsTelehealth: true,
    baseSlots: ['08:15 AM', '09:45 AM', '11:00 AM', '01:15 PM', '02:30 PM', '03:45 PM'],
  },
  {
    id: 'dr-hannah-lindqvist',
    name: 'Dr. Hannah Lindqvist',
    credentials: 'MD, FAAD',
    department: 'Dermatology',
    subspecialty: 'Clinical Skin Screening & Autoimmune Dermatology',
    campusWing: 'West Wing · Suite 218',
    yearsExperience: 9,
    languages: ['English', 'Swedish'],
    portraitUrl: null,
    monogram: 'HL',
    supportsTelehealth: true,
    baseSlots: ['09:15 AM', '10:30 AM', '11:45 AM', '01:30 PM', '03:00 PM', '04:00 PM'],
  },
];

export interface DayOption {
  dateIso: string;
  weekdayShort: string;
  monthShort: string;
  dayNumber: string;
  isWeekend: boolean;
}

export function buildUpcomingDates(daysCount: number, startFromDate?: Date): DayOption[] {
  const base = startFromDate ? new Date(startFromDate) : new Date();
  base.setHours(0, 0, 0, 0);

  const items: DayOption[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dayIdx = d.getDay();

    items.push({
      dateIso: `${yyyy}-${mm}-${dd}`,
      weekdayShort: d.toLocaleDateString('en-US', { weekday: 'short' }),
      monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
      dayNumber: dd,
      isWeekend: dayIdx === 0 || dayIdx === 6,
    });
  }
  return items;
}

export function getAvailableSlotsForDate(
  specialist: Specialist,
  dateIso: string,
): string[] {
  const dateObj = new Date(`${dateIso}T12:00:00Z`);
  const dayOfWeek = dateObj.getUTCDay();
  if (dayOfWeek === 0) {
    // Sundays: urgent telehealth morning slots only
    return specialist.supportsTelehealth ? specialist.baseSlots.slice(0, 2) : [];
  }
  if (dayOfWeek === 6) {
    return specialist.baseSlots.slice(0, 3);
  }
  return specialist.baseSlots;
}
