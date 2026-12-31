import { describe, expect, it } from 'vitest'

import { structLayout } from './gen5-bw2-struct'

// Invented structs in the shape of a move slot and a condition (#241): anonymous unions that hold
// an anonymous struct beside a whole word, and a named union of structs of bit-fields.
const UNION_SOURCE = `
struct Ticket {
    u8 gate;
    union {
        struct {
            u8 row;
            u8 seat;
            u8 aisle;
        };
        u16 block;
    };
    u8 stamp;
};

struct Stub {
    u16 serial;
    union {
        u32 whole;
        struct {
            u32 price : 7;
            u32 day : 4;
        } sale;
        struct {
            u32 price : 7;
            u32 hall : 9;
        } show;
    } code;
    Ticket ticket[2];
    u8 end;
};
`

// Scene: the page writes a move and its PP into a Pokemon's slot, and a condition's value by the
// bit-fields of its union (#241).
describe('structLayout on unions', () => {
  it("gives a union its largest member's size and alignment, its members one place", () => {
    expect(structLayout(UNION_SOURCE, 'Ticket')).toEqual({
      size: 8,
      align: 2,
      fields: {
        gate: { offset: 0, size: 1 },
        row: { offset: 2, size: 1 },
        seat: { offset: 3, size: 1 },
        aisle: { offset: 4, size: 1 },
        block: { offset: 2, size: 2 },
        stamp: { offset: 6, size: 1 },
      },
    })
  })

  // Scene: the client keeps the target's choice, an array of structs written in place beside two
  // actions, before the members that the change of the scenery writes (#273).
  it('lays out an array of structs written in place, and a union by its name', () => {
    const source = `
union Fare { u16 whole; struct { u8 zone; u8 class; } part; };
struct Coach {
    u8 number;
    struct {
        u32 *lamp;
        u8 seats[3];
    } rows[2];
    Fare fares[3];
    u8 end;
};
`
    const { size, fields } = structLayout(source, 'Coach')
    expect(fields.rows).toEqual({ offset: 4, size: 16 })
    expect(fields['rows.seats']).toEqual({ offset: 8, size: 3 })
    expect(fields.fares).toEqual({ offset: 20, size: 6 })
    expect(fields['fares.part.class']).toEqual({ offset: 21, size: 1 })
    expect(fields.end).toEqual({ offset: 26, size: 1 })
    expect(size).toBe(28)
  })

  it('keeps the bits of the bit-fields in a named union, under dotted paths', () => {
    const stub = structLayout(UNION_SOURCE, 'Stub')
    expect(stub.fields.code).toEqual({ offset: 4, size: 4 })
    expect(stub.fields['code.whole']).toEqual({ offset: 4, size: 4 })
    expect(stub.fields['code.sale']).toEqual({ offset: 4, size: 4 })
    expect(stub.fields['code.sale.price']).toEqual({ offset: 4, size: 4, bit: 0, bits: 7 })
    expect(stub.fields['code.sale.day']).toEqual({ offset: 4, size: 4, bit: 7, bits: 4 })
    expect(stub.fields['code.show.hall']).toEqual({ offset: 4, size: 4, bit: 7, bits: 9 })
    expect(stub.fields['ticket.block']).toEqual({ offset: 10, size: 2 })
    expect(stub.fields.ticket).toEqual({ offset: 8, size: 16 })
    expect(stub.fields.end).toEqual({ offset: 24, size: 1 })
    expect(stub.size).toBe(28)
  })
})
