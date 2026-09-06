// vendored from three-platformize@1.133.3 WechatPlatform/index.js（见 scripts/vendor-wechat-platform.js）
// @ts-nocheck —— 上游为无类型 JS，仅改 import 路径（../libs/X → ./X）

import URL from './URL';
import Blob from './Blob';
import atob from './atob';
import EventTarget, { Touch } from './EventTarget';
import XMLHttpRequest from './XMLHttpRequest';
import copyProperties from './copyProperties';
import { $DOMParser as DOMParser } from './DOMParser';
import { $TextDecoder as TextDecoder } from './TextDecoder';

function OffscreenCanvas(width, height) {
  // three r133 probes `new OffscreenCanvas(1, 1).getContext('2d')` while
  // creating its texture manager.  Omitting the options makes WeChat create a
  // WebGL offscreen canvas, which logs "Invalid context type [2d]" even though
  // three catches the failed probe.  This platform constructor is only exposed
  // to three's 2D texture-resize path, so create the canvas with that intent.
  return wx.createOffscreenCanvas({ type: '2d', width: width || 1, height: height || 1 });
}

export class WechatPlatform {
  constructor(canvas, width, height) {
    const systemInfo = wx.getSystemInfoSync();
    const isAndroid = systemInfo.platform === 'android';

    this.canvas = canvas;
    this.canvasW = width === undefined ? canvas.width : width;
    this.canvasH = height === undefined ? canvas.height : height;

    this.document = {
      createElementNS(_, type) {
        if (type === 'canvas') return canvas;
        if (type === 'img') return canvas.createImage();
      },
    };

    this.window = {
      innerWidth: systemInfo.windowWidth,
      innerHeight: systemInfo.windowHeight,
      devicePixelRatio: systemInfo.pixelRatio,

      URL: new URL(),
      AudioContext: function () {},
      requestAnimationFrame: this.canvas.requestAnimationFrame,
      cancelAnimationFrame: this.canvas.cancelAnimationFrame,
      DeviceOrientationEvent: {
        requestPermission() {
          return Promise.resolve('granted');
        },
      },
      DOMParser,
      TextDecoder,
    };

    [this.canvas, this.document, this.window].forEach(i => {
      const old = i.__proto__;
      i.__proto__ = {};
      i.__proto__.__proto__ = old;
      copyProperties(i.__proto__, EventTarget.prototype);
    });

    this.patchCanvas();

    this.onDeviceMotionChange = e => {
      e.type = 'deviceorientation';
      if (isAndroid) {
        e.alpha *= -1;
        e.beta *= -1;
        e.gamma *= -1;
      }
      this.window.dispatchEvent(e);
    };
  }

  patchCanvas() {
    const { canvasH, canvasW } = this;

    Object.defineProperty(this.canvas, 'style', {
      get() {
        return {
          width: this.width + 'px',
          height: this.height + 'px',
        };
      },
    });

    Object.defineProperty(this.canvas, 'clientHeight', {
      get() {
        return canvasH || this.height;
      },
    });

    Object.defineProperty(this.canvas, 'clientWidth', {
      get() {
        return canvasW || this.width;
      },
    });

    this.canvas.ownerDocument = this.document;
  }

  // 某些情况下IOS会不success不触发。。。
  patchXHR() {
    XMLHttpRequest.useFetchPatch = true;
    return this;
  }

  getGlobals() {
    return {
      atob: atob,
      Blob: Blob,
      window: this.window,
      document: this.document,
      HTMLCanvasElement: undefined,
      XMLHttpRequest: XMLHttpRequest,
      OffscreenCanvas: OffscreenCanvas,
      createImageBitmap: undefined,
    };
  }

  enableDeviceOrientation(interval) {
    return new Promise((resolve, reject) => {
      wx.onDeviceMotionChange(this.onDeviceMotionChange);
      wx.startDeviceMotionListening({
        interval,
        success: e => {
          resolve(e);
          this.enabledDeviceMotion = true;
        },
        fail: reject,
      });
    });
  }

  disableDeviceOrientation() {
    return new Promise((resolve, reject) => {
      wx.offDeviceMotionChange(this.onDeviceMotionChange);

      this.enabledDeviceMotion &&
        wx.stopDeviceMotionListening({
          success: () => {
            resolve();
            this.enabledDeviceMotion = false;
          },
          fail: reject,
        });
    });
  }

  dispatchTouchEvent(e = {}) {
    const target = { ...this };
    const changedTouches = e.changedTouches.map(touch => new Touch(touch));

    const event = {
      changedTouches: changedTouches,
      touches: e.touches.map(touch => new Touch(touch)),
      targetTouches: Array.prototype.slice.call(
        e.touches.map(touch => new Touch(touch)),
      ),
      timeStamp: e.timeStamp,
      target: target,
      currentTarget: target,
      type: e.type,
      cancelBubble: false,
      cancelable: false,
    };

    this.canvas.dispatchEvent(event);

    if (changedTouches.length) {
      const touch = changedTouches[0];
      const pointerEvent = {
        pageX: touch.pageX,
        pageY: touch.pageY,
        pointerId: touch.identifier,
        type: {
          touchstart: 'pointerdown',
          touchmove: 'pointermove',
          touchend: 'pointerup',
        }[e.type],
        pointerType: 'touch',
      };

      this.canvas.dispatchEvent(pointerEvent);
    }
  }

  dispose() {
    this.disableDeviceOrientation();
    // 缓解ios内存泄漏, 前后进出页面多几次，降低pixelRatio也可行
    this.canvas.width = 0;
    this.canvas.height = 0;
    if (this.canvas) this.canvas.ownerDocument = null;
    this.onDeviceMotionChange = null;
    this.document = null;
    this.window = null;
    this.canvas = null;
  }
}
