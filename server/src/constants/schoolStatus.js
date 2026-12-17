export const SCHOOL_STATUSES = ['pending', 'active', 'suspended', 'deactivated', 'rejected'];

export const TRANSITIONS = {
  approve: { from: ['pending'], to: 'active' },
  reject: { from: ['pending'], to: 'rejected' },
  suspend: { from: ['active'], to: 'suspended' },
  deactivate: { from: ['active', 'suspended'], to: 'deactivated' },
  activate: { from: ['suspended', 'deactivated'], to: 'active' },
};
