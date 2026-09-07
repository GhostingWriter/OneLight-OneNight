Page({
  onLoad(query) {
    const cigId = query && query.cigId ? query.cigId : 'baiqiao';
    wx.redirectTo({ url: '/pkg-ritual/ritual/ritual?cigId=' + encodeURIComponent(cigId) + '&modelReady=lighter4' });
  },
});
