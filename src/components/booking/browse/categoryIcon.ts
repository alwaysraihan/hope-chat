import { BookOpen, Brain, Briefcase, Clock, Code, Dumbbell, GraduationCap, Megaphone, Scale, Star, Stethoscope, type LucideIcon } from 'lucide-react-native';

/** Admin categories have free names, so the icon goes by a word in the English name. First match wins. */
const ICONS: [RegExp, LucideIcon][] = [
  [/psych|mental|counsel/i, Brain],
  [/doctor|health|medic/i, Stethoscope],
  [/influenc|creator/i, Megaphone],
  [/celeb|star|actor|artist/i, Star],
  [/tech|develop|software/i, Code],
  [/islam|scholar|relig/i, BookOpen],
  [/business|market|finance/i, Briefcase],
  [/educat|teach|study/i, GraduationCap],
  [/legal|law/i, Scale],
  [/fitness|lifestyle|sport/i, Dumbbell],
];

/** Null when nothing fits: a plain label is better than a wrong picture. */
export const categoryIcon = (name: string): LucideIcon | null => ICONS.find(([re]) => re.test(name))?.[1] ?? null;
export const AnytimeIcon = Clock;
