package sparsemap.js;

import jsinterop.annotations.JsMethod;
import jsinterop.annotations.JsPackage;
import jsinterop.annotations.JsType;

/** A JS Map keyed by number. */
@JsType(isNative = true, namespace = JsPackage.GLOBAL, name = "Map")
public final class JsNumberMap<V> {
  /** undefined if absent. */
  public native V get(int key);

  public native JsNumberMap<V> set(int key, V value);

  public native boolean has(int key);

  @JsMethod(name = "delete")
  public native boolean remove(int key);
}
