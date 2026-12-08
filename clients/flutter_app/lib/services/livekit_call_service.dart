import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:livekit_client/livekit_client.dart';

class LiveKitCallService extends ChangeNotifier {
  Room? _room;
  bool micMuted = false;
  bool cameraEnabled = false;
  bool speakerOn = true;
  ConnectionState connectionState = ConnectionState.disconnected;

  Room? get room => _room;

  Future<void> connectToLocalRoom({
    required String livekitLanUrl,
    required String token,
    required bool enableVideo,
  }) async {
    _room = Room(
      roomOptions: const RoomOptions(
        adaptiveStream: true,
        dynacast: true,
        defaultAudioPublishOptions: AudioPublishOptions(dtx: true),
        defaultVideoPublishOptions: VideoPublishOptions(
          simulcast: true,
        ),
      ),
    );

    _room!.addListener(() {
      connectionState = _room!.connectionState;
      notifyListeners();
    });

    await _room!.connect(livekitLanUrl, token);
    await _room!.localParticipant?.setMicrophoneEnabled(true);
    micMuted = false;

    if (enableVideo) {
      await _room!.localParticipant?.setCameraEnabled(true);
      cameraEnabled = true;
    }
    notifyListeners();
  }

  Future<void> toggleMic() async {
    micMuted = !micMuted;
    await _room?.localParticipant?.setMicrophoneEnabled(!micMuted);
    notifyListeners();
  }

  Future<void> toggleCamera() async {
    cameraEnabled = !cameraEnabled;
    await _room?.localParticipant?.setCameraEnabled(cameraEnabled);
    notifyListeners();
  }

  Future<void> switchCamera() async {
    final track = _room?.localParticipant?.videoTrackPublications.firstOrNull?.track;
    if (track is LocalVideoTrack) {
      final current = track.currentOptions;
      if (current is CameraCaptureOptions) {
        final nextPos = current.cameraPosition == CameraPosition.front
            ? CameraPosition.back
            : CameraPosition.front;
        await track.restartTrack(CameraCaptureOptions(cameraPosition: nextPos));
      }
    }
  }

  Future<void> hangUp() async {
    await _room?.disconnect();
    await _room?.dispose();
    _room = null;
    connectionState = ConnectionState.disconnected;
    notifyListeners();
  }
}
