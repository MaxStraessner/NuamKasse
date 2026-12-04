import {
  Banknote, Beef, BookOpen, Briefcase, Brush, Building, Candy, CircleHelp,
  CircleParking, Clapperboard, Coins, Cookie, Croissant, CupSoda, Dog, Droplets,
  Dumbbell, Flame, Flower, Gamepad2, Glasses, HandHeart, HandCoins, Hospital,
  KeyRound, Lamp, Microwave, Music, PaintRoller, Palette, Puzzle,
  Radio, Receipt, Scissors, Shield, ShoppingBag, Bath, Sofa,
  Soup, SprayCan, Stethoscope, Ticket, Trees, Truck, Tv, UsersRound, WashingMachine,
  Waves, Boxes, CreditCard, CalendarDays, Footprints, Gem, Heart, Smile,
  Baby,
  Bike,
  Bus,
  Cake,
  Car,
  CarTaxiFront,
  CircleEllipsis,
  Coffee,
  Fuel,
  Gift,
  HeartPulse,
  Hotel,
  House,
  Landmark,
  PawPrint,
  Phone,
  Pill,
  Plane,
  School,
  Shirt,
  ShoppingCart,
  Train,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

import type { CategoryIconKey } from "../types/category";
import { isCategoryIconKey } from "../types/category";

export const categoryIcons: Record<CategoryIconKey, LucideIcon> = {
  utensils: Utensils,
  "shopping-cart": ShoppingCart,
  "heart-pulse": HeartPulse,
  pill: Pill,
  zap: Zap,
  landmark: Landmark,
  wallet: Wallet,
  gift: Gift,
  plane: Plane,
  bike: Bike,
  car: Car,
  "car-taxi-front": CarTaxiFront,
  hotel: Hotel,
  house: House,
  cake: Cake,
  baby: Baby,
  shirt: Shirt,
  school: School,
  fuel: Fuel,
  phone: Phone,
  wifi: Wifi,
  wrench: Wrench,
  "paw-print": PawPrint,
  coffee: Coffee,
  bus: Bus,
  train: Train,
  "circle-ellipsis": CircleEllipsis,
};

// Original starter categories reuse the same icon for every child. Only refine
// known name/icon pairs. A different stored icon or a photo still takes priority.
const starterIcons: Partial<Record<CategoryIconKey, Record<string, LucideIcon>>> = {
  utensils: {
    Supermarkt: ShoppingCart, Bäckerei: Croissant, Metzgerei: Beef, Getränke: CupSoda,
    Café: Coffee, Imbiss: Cookie, Lieferdienst: Truck, Kantine: Soup, "Snacks und Süßigkeiten": Candy,
  },
  house: {
    Haushalt: ShoppingBag, Drogerie: Bath, Reinigungsmittel: SprayCan,
    Haushaltswaren: Boxes, Möbel: Sofa, Dekoration: Lamp, Küchengeräte: Microwave,
    Reparaturen: Wrench, Garten: Flower, Miete: KeyRound, Strom: Zap, Gas: Flame,
    Wasser: Droplets, Heizung: Waves, Nebenkosten: Receipt, Internet: Wifi,
    Rundfunkbeitrag: Radio, Renovierung: PaintRoller,
  },
  "heart-pulse": {
    Apotheke: Pill, Arzt: Stethoscope, Zahnarzt: Smile, Krankenhaus: Hospital,
    Medikamente: Pill, "Brille und Kontaktlinsen": Glasses, Physiotherapie: Dumbbell,
    Therapie: Heart, "medizinische Hilfsmittel": Briefcase, Pflege: HandHeart,
  },
  car: {
    Tanken: Fuel, "Bus und Bahn": Bus, Taxi: CarTaxiFront, Fahrrad: Bike,
    Autoreparatur: Wrench, Autowäsche: Droplets, Parken: CircleParking, Maut: Coins,
    Fahrzeugversicherung: Shield, Fahrzeugsteuer: Receipt,
  },
  baby: {
    Kindergarten: Building, Schule: School, Kleidung: Shirt, Spielzeug: Puzzle, Taschengeld: Coins,
    Betreuung: HandHeart, Ausflüge: Trees, Vereinsbeiträge: UsersRound,
  },
  shirt: {
    Schuhe: Footprints, Friseur: Scissors, Kosmetik: Brush, Körperpflege: Bath,
    Schmuck: Gem, Accessoires: ShoppingBag, Reinigung: WashingMachine,
  },
  cake: {
    Kino: Clapperboard, Sport: Dumbbell, Hobby: Palette, Musik: Music, Bücher: BookOpen,
    Spiele: Gamepad2, Veranstaltungen: Ticket, Ausflüge: Trees, Abonnements: Tv,
  },
  plane: {
    Unterkunft: Hotel, Bahn: Train, Mietwagen: Car, Verpflegung: Utensils,
    Eintritt: Ticket, Reiseversicherung: Shield, Souvenirs: Gift,
  },
  landmark: {
    Versicherungen: Shield, Bankgebühren: Coins, Kredite: HandCoins, Ratenzahlungen: CalendarDays,
    Steuern: Receipt, Gebühren: CreditCard, Telefon: Phone, Abonnements: Tv, Mitgliedschaften: UsersRound,
  },
  "paw-print": {
    Futter: Beef, Tierarzt: Stethoscope, Medikamente: Pill, Zubehör: ShoppingBag,
    Pflege: Brush, Versicherung: Shield, Hundeschule: Dog,
  },
  gift: { Spenden: HandHeart, "Unterstützung Familie": UsersRound, Bargeld: Banknote, "unbekannte Ausgabe": CircleHelp },
};

export function getCategoryIcon(iconKey: string, name?: string): LucideIcon {
  if (!isCategoryIconKey(iconKey)) return CircleEllipsis;
  const defaults = starterIcons[iconKey];
  if (defaults && name === "Sonstiges") return CircleEllipsis;
  if (defaults && name && Object.prototype.hasOwnProperty.call(defaults, name)) return defaults[name];
  return categoryIcons[iconKey];
}
