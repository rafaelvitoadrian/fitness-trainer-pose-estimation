#include <jni.h>
#include <stdlib.h>
#include "_cgo_export.h"

JNIEXPORT jbyteArray JNICALL Java_id_formlab_app_Scorer_dispatch(
    JNIEnv *env, jobject self, jint op, jlong handle, jbyteArray data) {
    jsize size = (*env)->GetArrayLength(env, data);
    jbyte *in = size ? (*env)->GetByteArrayElements(env, data, NULL) : NULL;
    if (size && !in) return NULL;
    int length = 0;
    void *out = score(op, handle, in, size, &length);
    if (in) (*env)->ReleaseByteArrayElements(env, data, in, JNI_ABORT);
    if (!out) return NULL;
    jbyteArray result = (*env)->NewByteArray(env, length);
    if (result) (*env)->SetByteArrayRegion(env, result, 0, length, out);
    free(out);
    return result;
}
