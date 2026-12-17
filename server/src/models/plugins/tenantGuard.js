// Defence in depth for tenant isolation: a query on a tenant-owned collection
// that does not name a schoolId throws instead of silently reading every school.
// Legitimate platform-wide queries must say so with .setOptions({ crossTenant: true }).
const QUERY_OPS = [
  'find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace',
  'countDocuments', 'distinct', 'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany',
];

const hasTenant = (filter) => filter && filter.schoolId !== undefined && typeof filter.schoolId !== 'undefined';

export function tenantGuard(schema) {
  schema.pre(QUERY_OPS, function guardQuery() {
    if (this.getOptions().crossTenant) return;
    if (!hasTenant(this.getFilter())) {
      throw new Error(`Tenant scope missing: ${this.model.modelName}.${this.op}`);
    }
  });

  schema.pre('aggregate', function guardAggregate() {
    if (this.options.crossTenant) return;
    const first = this.pipeline()[0];
    if (!hasTenant(first?.$match)) {
      throw new Error(`Tenant scope missing: ${this.model().modelName}.aggregate`);
    }
  });
}
