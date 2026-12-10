package sparsemap.js;

import jsinterop.annotations.JsOverlay;
import jsinterop.annotations.JsPackage;
import jsinterop.annotations.JsType;

/** A plain JS array, possibly with holes. */
@JsType(isNative = true, namespace = JsPackage.GLOBAL, name = "Array")
public final class JsArray<T> {
  public int length;

  public native int push(T value);

  public native JsArray<T> slice(int start, int end);

  public native JsArray<T> slice(int start);

  @SuppressWarnings("unchecked")
  public native JsArray<T> splice(int start, int deleteCount, T... items);

  /** array[index]: undefined for a hole. */
  @JsOverlay
  public T get(int index) {
    return JsArrays.get(this, index);
  }

  /** index in array: false for a hole. */
  @JsOverlay
  public boolean has(int index) {
    return JsArrays.has(this, index);
  }
}
