import { plantingHistoryFromDrafts } from '../../../src/utils/plantingHistory';

describe('planting history for field zones', () => {
  it('keeps multiple crops in every selected zone and both planting periods', () => {
    expect(
      plantingHistoryFromDrafts(
        [
          { id: 1, crop: ' Tomàquet ', period: 'current', sections: null },
          {
            id: 2,
            crop: 'Enciam',
            period: 'current',
            sections: ['Zona 1', 'Zona 3'],
          },
          { id: 3, crop: 'Blat', period: 'last-year', sections: ['Zona 2'] },
          { id: 4, crop: '   ', period: 'current', sections: null },
        ],
        ['Zona 1', 'Zona 2', 'Zona 3'],
      ),
    ).toEqual([
      { crop: 'Tomàquet', period: 'current', section: 'Zona 1' },
      { crop: 'Tomàquet', period: 'current', section: 'Zona 2' },
      { crop: 'Tomàquet', period: 'current', section: 'Zona 3' },
      { crop: 'Enciam', period: 'current', section: 'Zona 1' },
      { crop: 'Enciam', period: 'current', section: 'Zona 3' },
      { crop: 'Blat', period: 'last-year', section: 'Zona 2' },
    ]);
  });

  it('records a whole-field crop when no zones were drawn', () => {
    expect(
      plantingHistoryFromDrafts(
        [{ id: 1, crop: 'Patata', period: 'current', sections: null }],
        [],
      ),
    ).toEqual([{ crop: 'Patata', period: 'current', section: null }]);
  });
});
