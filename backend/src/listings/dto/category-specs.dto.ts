import { BadRequestException } from '@nestjs/common';

export interface PropertySpecs {
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  furnished: boolean;
  propertyType: 'apartment' | 'house' | 'villa' | 'commercial' | 'room' | string;
  utilitiesIncluded: string[];
}

export interface VehicleSpecs {
  make: string;
  model: string;
  year: number;
  transmission: 'automatic' | 'manual' | string;
  fuelType: 'petrol' | 'diesel' | 'electric' | 'hybrid' | string;
  seatingCapacity: number;
  mileageLimitDailyKm?: number | null;
}

export interface EquipmentSpecs {
  brand: string;
  model: string;
  equipmentType: 'camera_audio' | 'generator' | 'construction' | 'power_tools' | 'events' | string;
  powerSource: 'battery' | 'electric_cord' | 'petrol' | 'manual' | 'solar' | string;
  accessoriesIncluded: string[];
  operatorRequired: boolean;
}

export type CategorySpecifications = PropertySpecs | VehicleSpecs | EquipmentSpecs | Record<string, any>;

/**
 * Validates specifications object strictly according to listing kind.
 */
export function validateCategorySpecifications(kind: string, specs: unknown): Record<string, any> {
  if (specs === undefined || specs === null) {
    return {};
  }

  if (typeof specs !== 'object' || Array.isArray(specs)) {
    throw new BadRequestException('Specifications must be a valid JSON object');
  }

  const s = specs as Record<string, any>;

  if (kind === 'property') {
    if (s.bedrooms !== undefined && (typeof s.bedrooms !== 'number' || s.bedrooms < 0)) {
      throw new BadRequestException('Property specifications: bedrooms must be a non-negative number');
    }
    if (s.bathrooms !== undefined && (typeof s.bathrooms !== 'number' || s.bathrooms < 0)) {
      throw new BadRequestException('Property specifications: bathrooms must be a non-negative number');
    }
    if (s.areaSqm !== undefined && (typeof s.areaSqm !== 'number' || s.areaSqm <= 0)) {
      throw new BadRequestException('Property specifications: areaSqm must be a positive number');
    }
    if (s.furnished !== undefined && typeof s.furnished !== 'boolean') {
      throw new BadRequestException('Property specifications: furnished must be a boolean');
    }
    if (s.utilitiesIncluded !== undefined && !Array.isArray(s.utilitiesIncluded)) {
      throw new BadRequestException('Property specifications: utilitiesIncluded must be an array of strings');
    }
  } else if (kind === 'vehicle') {
    if (s.make !== undefined && (typeof s.make !== 'string' || !s.make.trim())) {
      throw new BadRequestException('Vehicle specifications: make must be a non-empty string');
    }
    if (s.model !== undefined && (typeof s.model !== 'string' || !s.model.trim())) {
      throw new BadRequestException('Vehicle specifications: model must be a non-empty string');
    }
    if (s.year !== undefined && (typeof s.year !== 'number' || s.year < 1950 || s.year > new Date().getFullYear() + 2)) {
      throw new BadRequestException(`Vehicle specifications: year must be a valid year between 1950 and ${new Date().getFullYear() + 2}`);
    }
    if (s.seatingCapacity !== undefined && (typeof s.seatingCapacity !== 'number' || s.seatingCapacity < 1 || s.seatingCapacity > 100)) {
      throw new BadRequestException('Vehicle specifications: seatingCapacity must be between 1 and 100');
    }
    if (s.transmission !== undefined && typeof s.transmission !== 'string') {
      throw new BadRequestException('Vehicle specifications: transmission must be a string');
    }
    if (s.fuelType !== undefined && typeof s.fuelType !== 'string') {
      throw new BadRequestException('Vehicle specifications: fuelType must be a string');
    }
  } else if (kind === 'equipment') {
    if (s.brand !== undefined && (typeof s.brand !== 'string' || !s.brand.trim())) {
      throw new BadRequestException('Equipment specifications: brand must be a non-empty string');
    }
    if (s.model !== undefined && (typeof s.model !== 'string' || !s.model.trim())) {
      throw new BadRequestException('Equipment specifications: model must be a non-empty string');
    }
    if (s.operatorRequired !== undefined && typeof s.operatorRequired !== 'boolean') {
      throw new BadRequestException('Equipment specifications: operatorRequired must be a boolean');
    }
    if (s.accessoriesIncluded !== undefined && !Array.isArray(s.accessoriesIncluded)) {
      throw new BadRequestException('Equipment specifications: accessoriesIncluded must be an array of strings');
    }
  }

  return s;
}
