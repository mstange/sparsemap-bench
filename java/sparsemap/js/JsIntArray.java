package sparsemap.js;

import jsinterop.annotations.JsOverlay;
import jsinterop.annotations.JsPackage;
import jsinterop.annotations.JsType;

/** A plain JS array of numbers. */
@JsType(isNative = true, namespace = JsPackage.GLOBAL, name = "Array")
public final class JsIntArray {
  public int length;

  public native int push(int value);

  public native JsIntArray slice(int start, int end);

  public native JsIntArray slice(int start);

  public native JsIntArray splice(int start, int deleteCount, int... items);

  @JsOverlay
  public int get(int index) {
    return JsArrays.getInt(this, index);
  }

  @JsOverlay
  public void set(int index, int value) {
    JsArrays.setInt(this, index, value);
  }
}
