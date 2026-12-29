package com.arquitechthor.kopichess;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DatabasePlugin.class);
        registerPlugin(ScreenPlugin.class);
        registerPlugin(ExportPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
