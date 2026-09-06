Component({
  options: { styleIsolation: 'apply-shared' },
  data: { imageFailed: false },
  properties: {
    kind: { type: String, value: 'pack' },
    src: {
      type: String,
      value: '',
      observer() { this.setData({ imageFailed: false }); },
    },
    objectId: { type: String, value: '' },
    name: { type: String, value: '' },
    caption: { type: String, value: '' },
    showMark: { type: Boolean, value: true },
    compact: { type: Boolean, value: false },
    scale: { type: Number, value: 1 },
  },
  methods: {
    onImageError() { this.setData({ imageFailed: true }); },
  },
});
