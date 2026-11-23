window.createFleetDemoData = date => {
  const models = ['ATTO 2 DM-i', 'DOLPHIN', 'SEALION 7', 'SEAL U DM-i'];
  const cars = models.map((model, index) => {
    const number = String(index + 1).padStart(2, '0');
    const id = 'DEMO' + number.padStart(13, '0');
    return {
      id, vin: id, model, plate: 'DEMO ' + number,
      colour: ['White', 'Blue', 'Grey', 'Black'][index], category: 'Press fleet',
    };
  });
  const types = [
    { name: 'Press review', colour: '#facc15', sort: 1 },
    { name: 'Content shoot', colour: '#93c5fd', sort: 2 },
  ];
  return {
    cars,
    models: models.map((name, sort) => ({ name, sort })),
    categories: [{ name: 'Press fleet', sort: 1, bookable: true, visible: true, collapsed: false }],
    types,
    plates: cars.map((car, index) => ({ id: index + 1, car_id: car.id, plate: car.plate, valid_from: date(-60) })),
    bookings: [
      { id: 1, car_id: cars[0].id, client: 'Sample press review', purpose: types[0].name, status: 'Confirmed', start_date: date(-1), end_date: date(2) },
      { id: 2, car_id: cars[1].id, client: 'Sample content shoot', purpose: types[1].name, status: 'Confirmed', start_date: date(3), end_date: date(6) },
    ],
    fleetCare: cars.flatMap((car, index) => [
      ...['casco', 'rca', 'itp', 'rovinieta', 'tyres'].map((kind, i) => ({
        car_id: car.id, kind, due_on: date([45, 6, 85, -2, 18][i] + index * 15), fuel_pct: null,
      })),
      { car_id: car.id, kind: 'fuel', due_on: null, fuel_pct: [65, 18, 92, 45][index] },
    ]),
  };
};
