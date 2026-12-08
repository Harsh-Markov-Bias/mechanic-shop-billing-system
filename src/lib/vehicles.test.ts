import { describe, expect, it } from 'vitest';
import { VEHICLE_CATALOG, buildCatalog, canonical, canonicalMake, joinMakeModel, splitMakeModel } from './vehicles';

describe('Vehicle catalogue', () => {
  const c = buildCatalog();

  it('choosing a model finds its make', () => {
    expect(c.makeOfModel.get('swift')).toBe('Maruti Suzuki');
    expect(c.makeOfModel.get('nexon')).toBe('Tata');
    expect(c.makeOfModel.get('bolero pickup')).toBe('Mahindra');
    expect(c.makeOfModel.get('dost')).toBe('Ashok Leyland');
    expect(c.makeOfModel.get('innova crysta')).toBe('Toyota');
  });

  it('has no duplicate models inside a make', () => {
    for (const [make, models] of Object.entries(VEHICLE_CATALOG)) {
      expect(new Set(models.map((m) => m.toLowerCase())).size, make).toBe(models.length);
    }
  });

  it('splits stored text back into make and model', () => {
    expect(splitMakeModel('Maruti Suzuki Swift')).toEqual({ make: 'Maruti Suzuki', model: 'Swift' });
    expect(splitMakeModel('Mercedes-Benz C-Class')).toEqual({ make: 'Mercedes-Benz', model: 'C-Class' });
    expect(splitMakeModel('Swift')).toEqual({ make: 'Maruti Suzuki', model: 'Swift' });
    expect(splitMakeModel('Maruti Swift')).toEqual({ make: 'Maruti Suzuki', model: 'Swift' }); // short name
    expect(splitMakeModel('Hindustan Ambassador')).toEqual({ make: 'Hindustan', model: 'Ambassador' });
    expect(splitMakeModel('Tata')).toEqual({ make: 'Tata', model: '' });
    expect(splitMakeModel('')).toEqual({ make: '', model: '' });
  });

  it('remembers models typed on past bills', () => {
    const c2 = buildCatalog(['Hyundai Santa Fe', 'Hindustan Ambassador']);
    expect(c2.modelsByMake.get('Hyundai')).toContain('Santa Fe');
    expect(c2.makes).toContain('Hindustan');
    expect(c2.makeOfModel.get('ambassador')).toBe('Hindustan');
  });

  it('joins and fixes spelling', () => {
    expect(joinMakeModel(' Tata ', 'Nexon')).toBe('Tata Nexon');
    expect(joinMakeModel('Tata', '')).toBe('Tata');
    expect(canonical('swift', ['Swift', 'Baleno'])).toBe('Swift');
    expect(canonical('Swiftt', ['Swift'])).toBe('Swiftt');
    expect(canonicalMake('maruti')).toBe('Maruti Suzuki');
    expect(canonicalMake('tata')).toBe('Tata');
    expect(canonicalMake('Hindustan')).toBe('Hindustan');
  });
});
