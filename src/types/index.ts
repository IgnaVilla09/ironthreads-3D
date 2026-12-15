export type Sector =
  | "body_front"
  | "body_back"
  | "sleeve_left"
  | "sleeve_right";

export type ShirtModel =
  | "shirt_nuevo"
  | "oversize"
  | "croptop"
  | "longtop"
  | "hoodie";

export const SHIRT_MODEL_LABELS: Record<ShirtModel, string> = {
  shirt_nuevo: "Clásica",
  oversize: "Oversize",
  croptop: "Crop Top",
  longtop: "Top largo",
  hoodie: "Buzo",
};

export const SHIRT_MODEL_LIST: ShirtModel[] = [
  "shirt_nuevo",
  "oversize",
  "croptop",
  "longtop",
  "hoodie",
];

export const PRESET_COLORS = [
  "#e8e8e8",
  "#666666",
  "#3d3d3d",
  "#2b2b2b",
  "#FFDBBB",
  "#e0cd95",
  "#654531",
  "#6A89A7",
  "#070738",
] as const;

export const DEFAULT_SHIRT_COLOR = PRESET_COLORS[0] ?? "#ffffff";

export const SECTOR_LABELS: Record<Sector, string> = {
  body_front: "Frente",
  body_back: "Espalda",
  sleeve_left: "Manga izquierda",
  sleeve_right: "Manga derecha",
};

export const SECTOR_LIST: Sector[] = [
  "body_front",
  "body_back",
  "sleeve_left",
  "sleeve_right",
];

export const SECTOR_TO_NODE: Record<Sector, string> = {
  body_front: "Object_4.002",
  body_back: "Object_4.001",
  sleeve_left: "Object_4.004",
  sleeve_right: "Object_4.003",
};

export type DecalImageVariant = "original" | "processed";

export interface DecalConfig {
  id: string;
  image: string;
  originalImage: string;
  processedImage: string | null;
  selectedImage: DecalImageVariant;
  originalFileName: string;
  processedFileName: string | null;
  imageWidth: number;
  imageHeight: number;
  position: [number, number, number];
  scaleX: number;
  scaleY: number;
  isScaleLinked: boolean;
  rotation: number;
}

export type DecalsBySector = Record<Sector, DecalConfig[]>;

export interface EstimatedDecalMeasurements {
  widthCm: number;
  heightCm: number;
}

export interface ExportedDecalConfig extends DecalConfig {
  estimatedMeasurements: EstimatedDecalMeasurements;
}

export interface CaptureAngle {
  angle: number;
  dataUrl: string;
}

export interface ShirtConfig {
  selectedModel: ShirtModel;
  shirtColor: string;
  garmentMeasurementsCm: {
    height: number;
    width: number;
  };
  decals: Partial<Record<Sector, ExportedDecalConfig[]>>;
}
