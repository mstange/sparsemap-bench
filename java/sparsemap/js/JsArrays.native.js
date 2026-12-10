/**
 * @param {!Array<*>} array
 * @param {number} index
 * @param {*} value
 */
sparsemap_js_JsArrays.put = function(array, index, value) {
  array[index] = value != null ? value : null;
};

/**
 * @param {!Array<*>} array
 * @param {number} index
 */
sparsemap_js_JsArrays.delete = function(array, index) {
  delete array[index];
};

/**
 * @param {!Array<*>} array
 * @param {number} index
 * @return {*}
 */
sparsemap_js_JsArrays.get = function(array, index) {
  return array[index];
};

/**
 * @param {!Array<*>} array
 * @param {number} index
 * @return {boolean}
 */
sparsemap_js_JsArrays.has = function(array, index) {
  return index in array;
};

/**
 * @param {!Array<number>} array
 * @param {number} index
 * @return {number}
 */
sparsemap_js_JsArrays.getInt = function(array, index) {
  return array[index];
};

/**
 * @param {!Array<number>} array
 * @param {number} index
 * @param {number} value
 */
sparsemap_js_JsArrays.setInt = function(array, index, value) {
  array[index] = value;
};
