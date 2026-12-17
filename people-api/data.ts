/**
 * Everything the people API knows. Every person, company, school, town and event here is made up.
 *
 * The data has deliberate traps for the chatbot: two people called Priya, two "Lakeside" events,
 * an event none of Jordan's colleagues attend, and people who keep their schedule private.
 */

export interface Company {
  id: string;
  name: string;
  industry: string;
}

export interface Person {
  id: string;
  name: string;
  title: string;
  /** Leads, heads, directors and staff engineers. Part of who counts as "important". */
  senior: boolean;
  companyId: string;
  pastCompanyIds: string[];
  skills: string[];
  school: string;
  /** Only people at the same company may see a private schedule. See privacy.ts. */
  schedulePrivate: boolean;
}

export interface EventRecord {
  id: string;
  name: string;
  topics: string[];
  city: string;
  /** YYYY-MM-DD, so dates compare correctly as plain text. */
  startsOn: string;
}

export interface Attendance {
  eventId: string;
  personId: string;
  speaking: boolean;
}

/** A fixed "today", so the same question always has the same right answer. */
export const TODAY = '2027-03-01';

export const companies: Company[] = [
  { id: 'c1', name: 'Brightwater Freight Tools', industry: 'logistics' },
  { id: 'c2', name: 'Hollowell Analytics', industry: 'data' },
  { id: 'c3', name: 'Quillfeather Logistics', industry: 'logistics' },
  { id: 'c4', name: 'Pemberwick Health Systems', industry: 'healthcare' },
  { id: 'c5', name: 'Nettlecombe Robotics', industry: 'robotics' },
  { id: 'c6', name: 'Varnholt Energy', industry: 'energy' },
  { id: 'c7', name: 'Sablethorn Studio', industry: 'design' },
  { id: 'c8', name: 'Marrowgate Financial', industry: 'finance' },
  { id: 'c9', name: 'Tidewhistle Games', industry: 'games' },
  { id: 'c10', name: 'Fernquill Foods', industry: 'food' },
  { id: 'c11', name: 'Kestrelmoor Cloud', industry: 'cloud software' },
  { id: 'c12', name: 'Dunmarrow Shipping', industry: 'logistics' },
];

const NORTHFEN = 'Northfen University';
const EASTMERE = 'Eastmere College';
const CALDER = 'Calderwick Institute';
const ROSSLYN = 'Rosslynd State';

/** Most people differ in only a few fields, so the rest have defaults. */
function person(
  id: string,
  name: string,
  title: string,
  companyId: string,
  skills: string[],
  school: string,
  more: { senior?: boolean; past?: string[]; schedulePrivate?: boolean } = {},
): Person {
  const { senior = false, past = [], schedulePrivate = false } = more;
  return { id, name, title, senior, companyId, pastCompanyIds: past, skills, school, schedulePrivate };
}

export const people: Person[] = [
  // Brightwater Freight Tools. Jordan is the person using the chatbot.
  person('p1', 'Jordan Vale', 'Senior Software Engineer', 'c1', ['TypeScript', 'SQL', 'React', 'data pipelines'], NORTHFEN, { past: ['c2'] }),
  person('p2', 'Priya Raman', 'Data Engineer', 'c1', ['Python', 'SQL', 'data pipelines'], EASTMERE, { past: ['c11'] }),
  person('p3', 'Marcus Oyelaran', 'Product Manager', 'c1', ['roadmaps', 'user research'], CALDER, { past: ['c12'] }),
  person('p4', 'Ingrid Tallow', 'Director of Engineering', 'c1', ['hiring', 'architecture'], ROSSLYN, { senior: true, past: ['c8'], schedulePrivate: true }),
  person('p5', 'Caleb Strand', 'Product Designer', 'c1', ['Figma', 'user research'], EASTMERE, { past: ['c7'] }),
  person('p6', 'Noemi Farkas', 'Support Lead', 'c1', ['customer support', 'writing'], CALDER, { senior: true }),
  person('p7', 'Theo Brandvold', 'Backend Engineer', 'c1', ['Go', 'PostgreSQL'], ROSSLYN, { past: ['c11'] }),

  // Hollowell Analytics, where Jordan used to work.
  person('p8', 'Dmitri Falk', 'Analytics Lead', 'c2', ['SQL', 'forecasting'], NORTHFEN, { senior: true }),
  person('p9', 'Priya Castell', 'Data Analyst', 'c2', ['SQL', 'dashboards'], CALDER, { past: ['c4'] }),
  person('p10', 'Yusuf Demirel', 'Platform Engineer', 'c2', ['Kubernetes', 'Python'], ROSSLYN, { past: ['c11'] }),
  person('p11', 'Lena Abernathy', 'Data Scientist', 'c2', ['Python', 'statistics'], EASTMERE),
  person('p12', 'Oskar Pihl', 'Solutions Consultant', 'c2', ['dashboards', 'workshops'], CALDER, { past: ['c6'] }),

  // Quillfeather Logistics
  person('p13', 'Helena Ortwin', 'Head of Data', 'c3', ['SQL', 'data pipelines', 'Python'], CALDER, { senior: true, past: ['c2'] }),
  person('p14', 'Ravi Subhedar', 'Operations Director', 'c3', ['planning', 'negotiation'], EASTMERE, { senior: true, past: ['c12'] }),
  person('p15', 'Colette Marchand', 'Route Planner', 'c3', ['planning', 'mapping'], ROSSLYN),
  person('p16', 'Bram Vossen', 'Warehouse Systems Engineer', 'c3', ['automation', 'Java'], CALDER, { past: ['c5'] }),
  person('p17', 'Nadia Kurbanova', 'People Partner', 'c3', ['hiring', 'coaching'], NORTHFEN),

  // Pemberwick Health Systems
  person('p18', 'Samuel Adewole', 'Chief Medical Information Officer', 'c4', ['clinical systems', 'privacy'], EASTMERE, { senior: true }),
  person('p19', 'Mirela Ionescu', 'Machine Learning Engineer', 'c4', ['Python', 'machine learning'], ROSSLYN, { past: ['c2'] }),
  person('p20', 'Hugo Lanthier', 'Integration Engineer', 'c4', ['Java', 'APIs'], CALDER),
  person('p21', 'Keiko Murasaka', 'Nurse Informaticist', 'c4', ['clinical systems', 'training'], EASTMERE),
  person('p22', 'Zoë Lindqvist', 'Head of Research', 'c4', ['statistics', 'clinical trials'], ROSSLYN, { senior: true }),

  // Nettlecombe Robotics
  person('p23', 'Tobias Wrenfield', 'Principal Engineer', 'c5', ['TypeScript', 'SQL', 'robot control'], NORTHFEN, { senior: true, past: ['c2'], schedulePrivate: true }),
  person('p24', 'Anneli Rautio', 'Robotics Lead', 'c5', ['robot control', 'C++'], EASTMERE, { senior: true }),
  person('p25', 'Javier Montoro', 'Firmware Engineer', 'c5', ['C++', 'electronics'], CALDER),
  person('p26', 'Farah Siddiqi', 'Computer Vision Researcher', 'c5', ['machine learning', 'Python'], ROSSLYN, { past: ['c4'] }),
  person('p27', 'Emil Kowalczuk', 'Test Engineer', 'c5', ['electronics', 'automation'], EASTMERE),

  // Varnholt Energy
  person('p28', 'Beatriz Salgueiro', 'VP of Grid Operations', 'c6', ['planning', 'energy markets'], CALDER, { senior: true }),
  person('p29', 'Owen Tregarth', 'Energy Analyst', 'c6', ['forecasting', 'energy markets'], ROSSLYN, { past: ['c8'] }),
  person('p30', 'Malika Benyahia', 'Data Engineer', 'c6', ['Python', 'Spark'], EASTMERE),
  person('p31', 'Stellan Ekdahl', 'Field Engineer', 'c6', ['electronics', 'safety'], CALDER),
  person('p32', 'Ruth Imanuel', 'Policy Adviser', 'c6', ['writing', 'energy markets'], NORTHFEN),

  // Sablethorn Studio
  person('p33', 'Camille Desrosier', 'Design Director', 'c7', ['branding', 'Figma'], ROSSLYN, { senior: true }),
  person('p34', 'Idris Falana', 'Illustrator', 'c7', ['illustration', 'animation'], EASTMERE, { past: ['c9'] }),
  person('p35', 'Petra Zelenka', 'UX Researcher', 'c7', ['user research', 'workshops'], CALDER),
  person('p36', 'Lorenzo Vitelli', 'Frontend Developer', 'c7', ['CSS', 'React'], ROSSLYN),
  person('p37', 'Maeve Corrigan', 'Studio Manager', 'c7', ['planning', 'budgets'], EASTMERE),

  // Marrowgate Financial
  person('p38', 'Anton Vasquez', 'Chief Risk Officer', 'c8', ['risk', 'regulation'], CALDER, { senior: true }),
  person('p39', 'Sunita Kalra', 'Reporting Analyst', 'c8', ['SQL', 'dashboards'], ROSSLYN),
  person('p40', 'Gregor Haldane', 'Head of Analytics', 'c8', ['SQL', 'risk'], EASTMERE, { senior: true }),
  person('p41', 'Leila Moradi', 'Security Engineer', 'c8', ['security', 'Go'], CALDER, { past: ['c11'] }),
  person('p42', 'Felix Aldercott', 'Payments Engineer', 'c8', ['Java', 'APIs'], ROSSLYN),

  // Tidewhistle Games
  person('p43', 'Kaia Thorsby', 'Game Designer', 'c9', ['game design', 'writing'], EASTMERE),
  person('p44', 'Mateo Rincon', 'Web Developer', 'c9', ['TypeScript', 'CSS'], CALDER),
  person('p45', 'Esme Whitlock', 'Art Director', 'c9', ['illustration', 'branding'], ROSSLYN, { senior: true, past: ['c7'] }),
  person('p46', 'Jonas Birkeland', 'Gameplay Programmer', 'c9', ['C++', 'animation'], EASTMERE),
  person('p47', 'Tamsin Crowle', 'AI Programmer', 'c9', ['machine learning', 'C++'], CALDER),

  // Fernquill Foods
  person('p48', 'Adaeze Okwuosa', 'Supply Chain Director', 'c10', ['planning', 'negotiation'], ROSSLYN, { senior: true, past: ['c3'] }),
  person('p49', 'Viktor Hrabal', 'Systems Administrator', 'c10', ['Linux', 'PostgreSQL'], EASTMERE),
  person('p50', 'Rosalind Tarrow', 'Head of People', 'c10', ['hiring', 'coaching'], CALDER, { senior: true }),
  person('p51', 'Emeka Nwankwo', 'Plant Manager', 'c10', ['safety', 'planning'], ROSSLYN, { senior: true }),

  // Kestrelmoor Cloud
  person('p52', 'Amara Nwosu', 'Staff Engineer', 'c11', ['TypeScript', 'React', 'APIs'], NORTHFEN, { senior: true }),
  person('p53', 'Simon Achterberg', 'Developer Advocate', 'c11', ['Kubernetes', 'writing'], CALDER),
  person('p54', 'Hana Novotna', 'Full Stack Engineer', 'c11', ['TypeScript', 'PostgreSQL'], ROSSLYN),
  person('p55', 'Darius Pelham', 'Site Reliability Lead', 'c11', ['Kubernetes', 'Linux'], EASTMERE, { senior: true }),
  person('p56', 'Ilse Vandermeer', 'Backend Engineer', 'c11', ['Go', 'APIs'], CALDER),

  // Dunmarrow Shipping
  person('p57', "Fergus O'Dell", 'Port Systems Analyst', 'c12', ['SQL', 'planning'], EASTMERE),
  person('p58', 'Chiara Bellandi', 'Fleet Manager', 'c12', ['planning', 'safety'], ROSSLYN, { senior: true }),
  person('p59', 'Kwame Boadu', 'Customs Specialist', 'c12', ['regulation', 'negotiation'], CALDER),
  person('p60', 'Astrid Solheim', 'Innovation Lead', 'c12', ['automation', 'workshops'], EASTMERE, { senior: true, past: ['c5'] }),
];

export const events: EventRecord[] = [
  { id: 'e1', name: 'Lakeside Data Summit', topics: ['data', 'analytics', 'logistics'], city: 'Port Ellery', startsOn: '2027-03-18' },
  { id: 'e2', name: 'Lakeside Design Week', topics: ['design', 'frontend'], city: 'Port Ellery', startsOn: '2027-04-12' },
  { id: 'e3', name: 'Copperline Dev Days', topics: ['cloud', 'backend', 'security'], city: 'Aldermoor', startsOn: '2027-04-22' },
  { id: 'e4', name: 'Winterlight Logistics Forum', topics: ['logistics', 'supply chain'], city: 'Kelder Bay', startsOn: '2027-02-09' },
  { id: 'e5', name: 'Saltmarsh Analytics Meetup', topics: ['data', 'analytics'], city: 'Kelder Bay', startsOn: '2027-03-25' },
  { id: 'e6', name: 'Foxmantle Frontend Conf', topics: ['frontend', 'design', 'web'], city: 'Aldermoor', startsOn: '2027-05-06' },
  { id: 'e7', name: 'Ironquay Freight Expo', topics: ['logistics', 'analytics', 'supply chain'], city: 'Kelder Bay', startsOn: '2027-05-20' },
  { id: 'e8', name: 'Thistledown Robotics Fair', topics: ['robotics', 'AI'], city: 'Marlhaven', startsOn: '2027-06-03' },
  { id: 'e9', name: 'Amberfall AI Gathering', topics: ['AI', 'data'], city: 'Port Ellery', startsOn: '2027-06-17' },
  { id: 'e10', name: 'Quartzmoor Cloud Camp', topics: ['cloud', 'backend'], city: 'Marlhaven', startsOn: '2027-04-08' },
  { id: 'e11', name: 'Bluebracken Health Tech Day', topics: ['healthcare', 'data'], city: 'Aldermoor', startsOn: '2027-05-13' },
  { id: 'e12', name: 'Moonpetal Game Jam', topics: ['games', 'design'], city: 'Marlhaven', startsOn: '2027-07-10' },
  { id: 'e13', name: 'Larkhollow Leaders Retreat', topics: ['leadership', 'hiring'], city: 'Larkhollow', startsOn: '2027-07-22' },
  { id: 'e14', name: 'Cinderpath Energy Forum', topics: ['energy', 'data', 'analytics'], city: 'Kelder Bay', startsOn: '2027-06-24' },
  { id: 'e15', name: 'Snowmelt Backend Workshop', topics: ['backend', 'cloud'], city: 'Aldermoor', startsOn: '2027-02-20' },
];

/** Who goes to an event. Speakers are listed first. */
function guestList(eventId: string, speakers: string[], others: string[]): Attendance[] {
  return [
    ...speakers.map((personId) => ({ eventId, personId, speaking: true })),
    ...others.map((personId) => ({ eventId, personId, speaking: false })),
  ];
}

export const attendance: Attendance[] = [
  ...guestList('e1', ['p2', 'p13', 'p22', 'p23'], ['p1', 'p3', 'p4', 'p8', 'p30', 'p40', 'p52', 'p57']),
  ...guestList('e2', ['p33'], ['p5', 'p34', 'p35', 'p37', 'p43', 'p45']),
  ...guestList('e3', ['p53'], ['p10', 'p25', 'p41', 'p54', 'p55', 'p56']),
  ...guestList('e4', ['p14'], ['p1', 'p3', 'p15', 'p57', 'p58', 'p59']),
  ...guestList('e5', ['p9'], ['p2', 'p11', 'p12', 'p13', 'p39']),
  ...guestList('e6', ['p52'], ['p1', 'p5', 'p33', 'p36', 'p44', 'p54']),
  ...guestList('e7', ['p14', 'p60'], ['p1', 'p3', 'p7', 'p16', 'p24', 'p58', 'p59']),
  ...guestList('e8', ['p24'], ['p3', 'p23', 'p25', 'p26', 'p27']),
  ...guestList('e9', ['p26'], ['p8', 'p10', 'p13', 'p19', 'p47']),
  ...guestList('e10', ['p55'], ['p7', 'p42', 'p49', 'p53', 'p56']),
  ...guestList('e11', ['p18'], ['p9', 'p19', 'p20', 'p21', 'p22']),
  ...guestList('e12', ['p45'], ['p35', 'p43', 'p44', 'p46', 'p47']),
  ...guestList('e13', ['p50'], ['p4', 'p6', 'p17', 'p28', 'p38', 'p48', 'p51']),
  ...guestList('e14', ['p28'], ['p12', 'p23', 'p29', 'p30', 'p31', 'p32']),
  ...guestList('e15', ['p54'], ['p7', 'p42', 'p49', 'p55']),
];
