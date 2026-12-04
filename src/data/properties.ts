export type PropertyZone = "frente-mar" | "quadra-mar" | "segunda-quadra";

export type Property = {
  id: string;
  name: string;
  zone: PropertyZone;
  image: string;
};

export type PropertySection = {
  id: PropertyZone;
  title: string;
  properties: Property[];
};

const SHARED_SAMPLES: Omit<Property, "id" | "zone">[] = [
  { name: "Brickell", image: "/properties/brickell.svg" },
  { name: "Vila Lavanda", image: "/properties/vila-lavanda.svg" },
  { name: "Ocean Tower", image: "/properties/ocean-tower.svg" },
];

function samplesFor(zone: PropertyZone): Property[] {
  return SHARED_SAMPLES.map((item, index) => ({
    ...item,
    id: `${zone}-${index + 1}`,
    zone,
  }));
}

export const PROPERTY_SECTIONS: PropertySection[] = [
  {
    id: "frente-mar",
    title: "Frente mar",
    properties: samplesFor("frente-mar"),
  },
  {
    id: "quadra-mar",
    title: "Quadra mar",
    properties: samplesFor("quadra-mar"),
  },
  {
    id: "segunda-quadra",
    title: "2a quadra",
    properties: samplesFor("segunda-quadra"),
  },
];
