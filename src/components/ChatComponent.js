import React, { useState, useEffect } from "react";
import axios from "axios";
import { Button, Input } from "antd";
import { AudioOutlined } from "@ant-design/icons";
import SpeechRecognition, { useSpeechRecognition } from "react-speech-recognition";
import Speech from "speak-tts";

const { Search } = Input;

const DOMAIN = "http://localhost:5001";

const searchContainer = {
  display: "flex",
  justifyContent: "center",
};

function getAxiosErrorText(error) {
  // axios 常见错误结构兜底：优先拿后端返回的信息，其次 message
  const data = error?.response?.data;

  if (typeof data === "string") {
    return data;
  }

  if (data && typeof data === "object") {
    // 常见：{ message: "..." }
    if (typeof data.message === "string") return data.message;
    // 兜底：把对象变成字符串（注意：不要直接返回对象给 React 渲染）
    try {
      return JSON.stringify(data);
    } catch (e) {
      // ignore
    }
  }

  return error?.message || String(error) || "Unknown error";
}

const ChatComponent = (props) => {
  const { handleResp, isLoading, setIsLoading } = props;

  const [searchValue, setSearchValue] = useState("");
  const [isChatModeOn, setIsChatModeOn] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [speech, setSpeech] = useState(null);

  // speech recognition
  const {
    transcript,
    listening,
    resetTranscript,
    browserSupportsSpeechRecognition,
    isMicrophoneAvailable,
  } = useSpeechRecognition();

  // init TTS
  useEffect(() => {
    const tts = new Speech();

    tts
      .init({
        volume: 1,
        lang: "en-US",
        rate: 1,
        pitch: 1,
        voice: "Google US English",
        splitSentences: true,
      })
      .then((data) => {
        console.log("Speech is ready, voices are available", data);
        setSpeech(tts);
      })
      .catch((e) => {
        console.error("An error occurred while initializing TTS:", e);
        // 不阻塞 UI，只是 TTS 不可用
        setSpeech(null);
      });
  }, []);

  // 当停止监听且 transcript 有内容时：自动发起 onSearch
  useEffect(() => {
    if (!listening && transcript) {
      (async () => await onSearch(transcript))();
      setIsRecording(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, transcript]);

  const resetEverything = () => {
    resetTranscript();
  };

  const userStartConvo = () => {
    SpeechRecognition.startListening(); // 你也可以传 { continuous: true, language: "en-US" }
    setIsRecording(true);
    resetEverything();
  };

  const talk = (what2say) => {
    if (!speech) {
      // TTS 没初始化成功时，直接跳过（不会报错）
      console.warn("TTS not ready, skip speaking.");
      userStartConvo(); // 如果你希望说完后继续听，这里仍可继续听
      return;
    }

    speech
      .speak({
        text: String(what2say ?? ""),
        queue: false,
        listeners: {
          onstart: () => console.log("Start utterance"),
          onend: () => console.log("End utterance"),
          onresume: () => console.log("Resume utterance"),
          onboundary: (event) => {
            console.log(
              `${event.name} boundary reached after ${event.elapsedTime} milliseconds.`
            );
          },
        },
      })
      .then(() => {
        console.log("Speak success!");
        userStartConvo();
      })
      .catch((e) => {
        console.error("TTS speak error:", e);
        // 说失败也别卡死流程
        userStartConvo();
      });
  };

  const chatModeClickHandler = () => {
    setIsChatModeOn((prev) => !prev);
    setIsRecording(false);
    SpeechRecognition.stopListening();
  };

  const recordingClickHandler = () => {
    // 兼容：不支持语音/无麦克风权限时，不要启动录音
    if (!browserSupportsSpeechRecognition) {
      handleResp("", "Your browser does not support speech recognition.");
      return;
    }
    if (!isMicrophoneAvailable) {
      handleResp("", "Microphone is not available. Please allow microphone permission.");
      return;
    }

    if (isRecording) {
      setIsRecording(false);
      SpeechRecognition.stopListening();
    } else {
      setIsRecording(true);
      resetEverything();
      SpeechRecognition.startListening();
    }
  };

  const onSearch = async (question) => {
    // question 可能来自 transcript，保证是字符串
    const q = String(question ?? "").trim();
    if (!q) return;

    setSearchValue("");
    setIsLoading(true);

    try {
      const response = await axios.get(`${DOMAIN}/chat`, {
        params: { question: q },
      });

      // response.data 有可能是对象：确保传出去可渲染
      const data =
        typeof response.data === "string" ? response.data : JSON.stringify(response.data);

      handleResp(q, data);

      if (isChatModeOn) {
        talk(data);
      }
    } catch (error) {
      console.error(error);

      // ✅ 关键：把 Error/对象转成字符串再传给 handleResp
      const errorText = getAxiosErrorText(error);
      handleResp(q, errorText);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    setSearchValue(e.target.value);
  };

  return (
    <div style={searchContainer}>
      {!isChatModeOn && (
        <Search
          placeholder="input search text"
          enterButton="Ask"
          size="large"
          onSearch={onSearch}
          loading={isLoading}
          value={searchValue}
          onChange={handleChange}
        />
      )}

      <Button
        type="primary"
        size="large"
        danger={isChatModeOn}
        onClick={chatModeClickHandler}
        style={{ marginLeft: "5px" }}
      >
        Chat Mode: {isChatModeOn ? "On" : "Off"}
      </Button>

      {isChatModeOn && (
        <Button
          type="primary"
          icon={<AudioOutlined />}
          size="large"
          danger={isRecording}
          onClick={recordingClickHandler}
          style={{ marginLeft: "5px" }}
        >
          {isRecording ? "Recording..." : "Click to record"}
        </Button>
      )}
    </div>
  );
};

export default ChatComponent;
