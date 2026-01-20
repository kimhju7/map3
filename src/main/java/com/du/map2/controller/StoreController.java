package com.du.map2.controller;

import com.du.map2.service.StoreService;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import java.util.List;

@Controller
public class StoreController {

    private final StoreService service;

    public StoreController(StoreService service) {
        this.service = service;
    }

    @GetMapping("/")
    public String mapPage() {
        return "map";
    }

    @GetMapping("/api/points")
    @ResponseBody
    public List<double[]> points() {
        return service.getPoints();
    }
}