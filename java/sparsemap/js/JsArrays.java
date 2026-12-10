package sparsemap.js;

import jsinterop.annotations.JsMethod;

/** The JS array utilities Docs' map uses (in kix_core: Kt, msc, JA, Is, Cq). */
public final class JsArrays {
  /** The index of key in the sorted keys, or -(insertion point) - 1. (Kt) */
  public static int binarySearch(JsIntArray keys, int key) {
    int low = 0;
    int high = keys.length;
    while (low < high) {
      int mid = (low + high) >> 1;
      int comparison = Integer.compare(key, keys.get(mid));
      if (comparison == 0) {
        return mid;
      }
      if (comparison > 0) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    return -1 - low;
  }

  /** Adds key to the sorted keys unless present, with fast paths for the last two slots. (JA) */
  public static void insertSorted(JsIntArray keys, int key) {
    int size = keys.length;
    int last = size > 0 ? Integer.compare(key, keys.get(size - 1)) : 0;
    if (size == 0 || last > 0) {
      keys.push(key);
    } else if ((size == 1 || Integer.compare(key, keys.get(size - 2)) > 0) && last < 0) {
      keys.push(keys.get(size - 1));
      keys.set(size - 1, key);
    } else {
      int index = binarySearchFirst(keys, key);
      if (index < 0) {
        keys.splice(-(index + 1), 0, key);
      }
    }
  }

  /** Like binarySearch, but finds the first of equal keys. (msc) */
  private static int binarySearchFirst(JsIntArray keys, int key) {
    int low = 0;
    int high = keys.length;
    boolean found = false;
    while (low < high) {
      int mid = (low + high) >> 1;
      int k = keys.get(mid);
      if (key > k) {
        low = mid + 1;
      } else {
        high = mid;
        found = key == k;
      }
    }
    return found ? low : -1 - low;
  }

  /** array[index] = value, storing undefined as null. (Is) */
  @JsMethod
  public static native <T> void put(JsArray<T> array, int index, T value);

  /** delete array[index]. (Cq) */
  @JsMethod
  public static native void delete(JsArray<?> array, int index);

  @JsMethod
  static native <T> T get(JsArray<T> array, int index);

  @JsMethod
  static native boolean has(JsArray<?> array, int index);

  @JsMethod
  static native int getInt(JsIntArray array, int index);

  @JsMethod
  static native void setInt(JsIntArray array, int index, int value);

  private JsArrays() {}
}
