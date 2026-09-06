Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    show: { type: Boolean, value: false },
    eyebrow: { type: String, value: '' },
    title: { type: String, value: '' },
    copy: { type: String, value: '' },
    rows: { type: Array, value: [] },
    closeLabel: { type: String, value: '收起资料' },
  },
  methods: {
    close() { this.triggerEvent('close'); },
    noop() {},
  },
});
