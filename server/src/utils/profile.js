const FIELDS = [
  ['email', (s) => s.email],
  ['phone', (s) => s.phone],
  ['address', (s) => s.address?.line1 && s.address?.city],
  ['registrationNumber', (s) => s.registrationNumber],
  ['affiliationBoard', (s) => s.affiliationBoard],
  ['establishedYear', (s) => s.establishedYear],
  ['academicSession', (s) => s.academicSession],
  ['timings', (s) => s.timings?.opens && s.timings?.closes],
  ['totalBuildings', (s) => s.totalBuildings != null],
  ['emergencyContacts', (s) => s.emergencyContacts?.length],
];

export function profileCompleteness(school) {
  const missing = FIELDS.filter(([, filled]) => !filled(school)).map(([key]) => key);
  return { percent: Math.round(((FIELDS.length - missing.length) / FIELDS.length) * 100), missing };
}
