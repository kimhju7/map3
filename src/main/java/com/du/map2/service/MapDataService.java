package com.du.map2.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
public class MapDataService {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    public List<Map<String, Object>> getMapDataByType(String type) {
        String sql = "";

        switch (type.toLowerCase()) {
            case "cctv":
                sql = "SELECT * FROM cctv";
                break;
            case "police":
                sql = "SELECT * FROM police";
                break;
            case "streetlight":
                sql = "SELECT * FROM streetlight";
                break;
            case "population":
                sql = "SELECT * FROM population";
                break;
            default:
                // 잘못된 타입이 들어왔을 때 빈 리스트를 반환하거나 예외를 던집니다.
                return new ArrayList<>();
        }

        return jdbcTemplate.queryForList(sql);
    }
}